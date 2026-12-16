using System.Text;
using LibrarayManagment.Core.Entities;
using LibrarayManagment.Core.Interfaces;
using LibrarayManagment.Repository.Data;
using LibrarayManagment.Repository.Tenancy;
using LibrarayManagment.Service.Interfaces;
using LibrarayManagment.Service.Options;
using LibrarayManagment.Service.Services;
using LibraryManagment.Server.Middleware;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Npgsql;
using Serilog;

var builder = WebApplication.CreateBuilder(args);

builder.Host.UseSerilog((context, configuration) =>
    configuration
        .ReadFrom.Configuration(context.Configuration)
        .WriteTo.Console());

// Add services to the container.
var csBuilder = new NpgsqlConnectionStringBuilder(
    builder.Configuration.GetConnectionString("DefaultConnection"));
if (string.IsNullOrEmpty(csBuilder.Password))
{
    csBuilder.Password = builder.Configuration["Database:Password"];
}

builder.Services.AddScoped<TenantContext>();
builder.Services.AddScoped<ITenantContext>(sp => sp.GetRequiredService<TenantContext>());

builder.Services.AddDbContext<LibraryDbContext>(options =>
    options.UseNpgsql(csBuilder.ConnectionString));

builder.Services.Configure<JwtOptions>(builder.Configuration.GetSection(JwtOptions.SectionName));
var jwtOptions = builder.Configuration.GetSection(JwtOptions.SectionName).Get<JwtOptions>() ?? new JwtOptions();

builder.Services
    .AddIdentityCore<AppUser>(options =>
    {
        var idSection = builder.Configuration.GetSection("Identity");
        options.Password.RequiredLength = idSection.GetValue("Password:RequiredLength", 8);
        options.Password.RequireDigit = idSection.GetValue("Password:RequireDigit", true);
        options.Password.RequireUppercase = idSection.GetValue("Password:RequireUppercase", true);
        options.Password.RequireLowercase = idSection.GetValue("Password:RequireLowercase", false);
        options.Password.RequireNonAlphanumeric = idSection.GetValue("Password:RequireNonAlphanumeric", false);

        options.Lockout.MaxFailedAccessAttempts = idSection.GetValue("Lockout:MaxFailedAccessAttempts", 5);
        options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(idSection.GetValue("Lockout:DefaultLockoutMinutes", 15));
        options.Lockout.AllowedForNewUsers = true;

        options.User.RequireUniqueEmail = idSection.GetValue("RequireUniqueEmail", true);
    })
    .AddRoles<IdentityRole<Guid>>()
    .AddEntityFrameworkStores<LibraryDbContext>()
    .AddDefaultTokenProviders();

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidateAudience = true,
            ValidateLifetime = true,
            ValidateIssuerSigningKey = true,
            ValidIssuer = jwtOptions.Issuer,
            ValidAudience = jwtOptions.Audience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtOptions.SigningKey)),
            ClockSkew = TimeSpan.FromSeconds(30)
        };
    });

builder.Services.AddAuthorization();
builder.Services.AddScoped<IAuthService, AuthService>();

builder.Services.AddHealthChecks()
    .AddDbContextCheck<LibraryDbContext>();

builder.Services.AddControllers();
// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddOpenApi();

var app = builder.Build();

app.UseSerilogRequestLogging();

app.UseDefaultFiles();
app.MapStaticAssets();

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<LibraryDbContext>();
    await TenantSeeder.SeedAsync(db);
}

app.UseHttpsRedirection();

app.UseMiddleware<TenantResolutionMiddleware>();

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.MapHealthChecks("/health");

app.MapFallbackToFile("/index.html");

app.Run();
