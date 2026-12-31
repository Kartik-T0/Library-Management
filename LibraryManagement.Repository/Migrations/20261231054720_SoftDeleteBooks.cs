using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LibraryManagement.Repository.Migrations
{
    /// <inheritdoc />
    public partial class SoftDeleteBooks : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "DeletedOnUtc",
                table: "books",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<bool>(
                name: "IsDeleted",
                table: "books",
                type: "boolean",
                nullable: false,
                defaultValue: false);

            migrationBuilder.CreateIndex(
                name: "IX_books_TenantId_IsDeleted",
                table: "books",
                columns: new[] { "TenantId", "IsDeleted" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_books_TenantId_IsDeleted",
                table: "books");

            migrationBuilder.DropColumn(
                name: "DeletedOnUtc",
                table: "books");

            migrationBuilder.DropColumn(
                name: "IsDeleted",
                table: "books");
        }
    }
}
