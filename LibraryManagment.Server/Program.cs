using System.Text;
using System.Text.Json.Serialization;
using LibrarayManagment.Core.Entities;
using LibrarayManagment.Core.Interfaces;
using LibrarayManagment.Core.Security;
using LibrarayManagment.Repository.Auditing;
using LibrarayManagment.Repository.Data;
using LibrarayManagment.Repository.Storage;
using LibrarayManagment.Repository.Tenancy;
using LibrarayManagment.Service.Interfaces;
using LibrarayManagment.Service.Options;
using LibrarayManagment.Service.Services;
using LibraryManagment.Server.BackgroundJobs;
using LibraryManagment.Server.Middleware;
using LibraryManagment.Server.Services;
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

builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<TenantContext>();
builder.Services.AddScoped<ITenantContext>(sp => sp.GetRequiredService<TenantContext>());
builder.Services.AddScoped<ICurrentUserContext, HttpCurrentUserContext>();
builder.Services.AddScoped<AuditSaveChangesInterceptor>();

builder.Services.AddDbContext<LibraryDbContext>((sp, options) =>
    options.UseNpgsql(csBuilder.ConnectionString)
        .AddInterceptors(sp.GetRequiredService<AuditSaveChangesInterceptor>()));

builder.Services.Configure<JwtOptions>(builder.Configuration.GetSection(JwtOptions.SectionName));
builder.Services.Configure<LoanPolicyOptions>(builder.Configuration.GetSection(LoanPolicyOptions.SectionName));
builder.Services.Configure<HoldPolicyOptions>(builder.Configuration.GetSection(HoldPolicyOptions.SectionName));
builder.Services.Configure<FinePolicyOptions>(builder.Configuration.GetSection(FinePolicyOptions.SectionName));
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

builder.Services.AddAuthorization(options =>
{
    foreach (var permission in Permissions.All)
    {
        options.AddPolicy(permission, policy => policy.RequireClaim(Permissions.ClaimType, permission));
    }
});
builder.Services.AddScoped<IAuthService, AuthService>();
builder.Services.AddScoped<IMemberService, MemberService>();
builder.Services.AddSingleton<IFileStorage>(sp =>
{
    var env = sp.GetRequiredService<IHostEnvironment>();
    return new LocalFileStorage(Path.Combine(env.ContentRootPath, "storage"));
});
builder.Services.AddScoped<IBookService, BookService>();
builder.Services.AddScoped<ICirculationService, CirculationService>();
builder.Services.AddScoped<IHoldService, HoldService>();
builder.Services.AddScoped<IFineService, FineService>();
builder.Services.AddScoped<IMemberPortalService, MemberPortalService>();
builder.Services.AddScoped<IDashboardService, DashboardService>();
builder.Services.AddScoped<IReportService, ReportService>();
builder.Services.AddScoped<IAuditQueryService, AuditQueryService>();
builder.Services.AddHostedService<HoldExpiryBackgroundService>();
builder.Services.AddProblemDetails();
builder.Services.AddHttpClient();

builder.Services.AddHealthChecks()
    .AddDbContextCheck<LibraryDbContext>();

builder.Services.AddControllers()
    .AddJsonOptions(options =>
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter()));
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
    var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole<Guid>>>();
    await RoleSeeder.SeedAsync(roleManager);
    var userManager = scope.ServiceProvider.GetRequiredService<UserManager<AppUser>>();
    await UserSeeder.SeedAsync(db, userManager);
    await SampleDataSeeder.SeedAsync(db);
    await UserSeeder.ProvisionMissingMemberLoginsAsync(db, userManager);
}

app.UseHttpsRedirection();

app.UseMiddleware<TenantResolutionMiddleware>();

app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.MapHealthChecks("/health");

app.MapFallbackToFile("/index.html");

app.Run();
