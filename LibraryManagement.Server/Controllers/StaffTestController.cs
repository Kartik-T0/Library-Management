using LibraryManagement.Core.Security;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace LibraryManagement.Server.Controllers;

[ApiController]
[Route("api/staff")]
public class StaffTestController : ControllerBase
{
    [Authorize(Policy = Permissions.BooksManage)]
    [HttpGet("books")]
    public IActionResult GetBooks() => Ok(new { message = "Access granted: books.manage" });

    [Authorize(Policy = Permissions.LoansIssue)]
    [HttpPost("loans")]
    public IActionResult IssueLoan() => Ok(new { message = "Access granted: loans.issue" });
}
