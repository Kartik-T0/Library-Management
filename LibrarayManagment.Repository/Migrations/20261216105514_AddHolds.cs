using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LibrarayManagment.Repository.Migrations
{
    /// <inheritdoc />
    public partial class AddHolds : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "holds",
                columns: table => new
                {
                    Id = table.Column<Guid>(type: "uuid", nullable: false),
                    TenantId = table.Column<Guid>(type: "uuid", nullable: false),
                    BookId = table.Column<Guid>(type: "uuid", nullable: false),
                    MemberId = table.Column<Guid>(type: "uuid", nullable: false),
                    PlacedOnUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    Status = table.Column<string>(type: "character varying(24)", maxLength: 24, nullable: false),
                    AssignedBookCopyId = table.Column<Guid>(type: "uuid", nullable: true),
                    ReadyOnUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    ExpiresOnUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    RowVersion = table.Column<byte[]>(type: "bytea", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_holds", x => x.Id);
                    table.ForeignKey(
                        name: "FK_holds_book_copies_AssignedBookCopyId",
                        column: x => x.AssignedBookCopyId,
                        principalTable: "book_copies",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_holds_books_BookId",
                        column: x => x.BookId,
                        principalTable: "books",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_holds_members_MemberId",
                        column: x => x.MemberId,
                        principalTable: "members",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_holds_AssignedBookCopyId",
                table: "holds",
                column: "AssignedBookCopyId");

            migrationBuilder.CreateIndex(
                name: "IX_holds_BookId",
                table: "holds",
                column: "BookId");

            migrationBuilder.CreateIndex(
                name: "IX_holds_MemberId",
                table: "holds",
                column: "MemberId");

            migrationBuilder.CreateIndex(
                name: "IX_holds_TenantId_BookId_MemberId",
                table: "holds",
                columns: new[] { "TenantId", "BookId", "MemberId" },
                unique: true,
                filter: "\"Status\" IN ('Waiting', 'ReadyForPickup')");

            migrationBuilder.CreateIndex(
                name: "IX_holds_TenantId_BookId_Status",
                table: "holds",
                columns: new[] { "TenantId", "BookId", "Status" });

            migrationBuilder.CreateIndex(
                name: "IX_holds_TenantId_MemberId_Status",
                table: "holds",
                columns: new[] { "TenantId", "MemberId", "Status" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "holds");
        }
    }
}
