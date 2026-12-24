using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LibraryManagement.Repository.Migrations
{
    /// <inheritdoc />
    public partial class AddReportingIndexes : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql("""
                ALTER TABLE "Announcements" ADD COLUMN IF NOT EXISTS "ExpiresOnUtc" timestamp with time zone;
                CREATE INDEX IF NOT EXISTS "IX_members_TenantId_JoinedOnUtc" ON members ("TenantId", "JoinedOnUtc");
                CREATE INDEX IF NOT EXISTS "IX_loans_TenantId_IssuedOnUtc" ON loans ("TenantId", "IssuedOnUtc");
                CREATE INDEX IF NOT EXISTS "IX_fines_TenantId_ResolvedOnUtc" ON fines ("TenantId", "ResolvedOnUtc");
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_members_TenantId_JoinedOnUtc",
                table: "members");

            migrationBuilder.DropIndex(
                name: "IX_loans_TenantId_IssuedOnUtc",
                table: "loans");

            migrationBuilder.DropIndex(
                name: "IX_fines_TenantId_ResolvedOnUtc",
                table: "fines");

            migrationBuilder.DropColumn(
                name: "ExpiresOnUtc",
                table: "Announcements");
        }
    }
}
