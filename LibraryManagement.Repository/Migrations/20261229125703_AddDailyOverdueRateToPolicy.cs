using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace LibraryManagement.Repository.Migrations
{
    /// <inheritdoc />
    public partial class AddDailyOverdueRateToPolicy : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<decimal>(
                name: "DailyOverdueRate",
                table: "circulation_policies",
                type: "numeric(10,2)",
                precision: 10,
                scale: 2,
                nullable: false,
                defaultValue: 5.00m);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "DailyOverdueRate",
                table: "circulation_policies");
        }
    }
}
