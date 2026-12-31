using LibraryManagement.Core.Entities;
using LibraryManagement.Core.Enums;
using Microsoft.EntityFrameworkCore;

namespace LibraryManagement.Repository.Data;

public static class SampleDataSeeder
{
    public static async Task SeedAsync(LibraryDbContext db)
    {
        var tenants = await db.Tenants.AsNoTracking().ToListAsync();
        foreach (var tenant in tenants)
        {
            var hasBooks = await db.Books.IgnoreQueryFilters()
                .AnyAsync(b => b.TenantId == tenant.Id && b.Isbn == "9780525559474");
            if (hasBooks) continue;

            var now = DateTime.UtcNow;

            // 1. Books & Copies
            var books = new[]
            {
                new Book
                {
                    Id = Guid.NewGuid(), TenantId = tenant.Id,
                    Title = "The Midnight Library", Author = "Matt Haig", Isbn = "9780525559474",
                    Publisher = "Viking", PublicationYear = 2020, Category = "Fiction",
                    Description = "Between life and death there is a library.", CreatedAtUtc = now, UpdatedAtUtc = now
                },
                new Book
                {
                    Id = Guid.NewGuid(), TenantId = tenant.Id,
                    Title = "The Creative Act", Author = "Rick Rubin", Isbn = "9780593652886",
                    Publisher = "Penguin Press", PublicationYear = 2023, Category = "Arts",
                    Description = "A way of being.", CreatedAtUtc = now, UpdatedAtUtc = now
                },
                new Book
                {
                    Id = Guid.NewGuid(), TenantId = tenant.Id,
                    Title = "Clean Architecture", Author = "Robert C. Martin", Isbn = "9780134494166",
                    Publisher = "Prentice Hall", PublicationYear = 2017, Category = "Technology",
                    Description = "A craftsman's guide to software structure and design.", CreatedAtUtc = now, UpdatedAtUtc = now
                },
                new Book
                {
                    Id = Guid.NewGuid(), TenantId = tenant.Id,
                    Title = "Sapiens", Author = "Yuval Noah Harari", Isbn = "9780062316097",
                    Publisher = "Harper", PublicationYear = 2015, Category = "History",
                    Description = "A brief history of humankind.", CreatedAtUtc = now, UpdatedAtUtc = now
                }
            };
            db.Books.AddRange(books);

            var prefix = tenant.Subdomain.ToUpperInvariant()[..3];
            var copies = new[]
            {
                new BookCopy { Id = Guid.NewGuid(), TenantId = tenant.Id, BookId = books[0].Id, Barcode = $"{prefix}-1001", Status = CopyStatus.OnLoan, Location = "Fiction A1", AcquiredOnUtc = now.AddMonths(-6) },
                new BookCopy { Id = Guid.NewGuid(), TenantId = tenant.Id, BookId = books[0].Id, Barcode = $"{prefix}-1002", Status = CopyStatus.Available, Location = "Fiction A1", AcquiredOnUtc = now.AddMonths(-6) },
                new BookCopy { Id = Guid.NewGuid(), TenantId = tenant.Id, BookId = books[1].Id, Barcode = $"{prefix}-2001", Status = CopyStatus.OnLoan, Location = "Arts B2", AcquiredOnUtc = now.AddMonths(-4) },
                new BookCopy { Id = Guid.NewGuid(), TenantId = tenant.Id, BookId = books[2].Id, Barcode = $"{prefix}-3001", Status = CopyStatus.Available, Location = "Tech C1", AcquiredOnUtc = now.AddMonths(-3) },
                new BookCopy { Id = Guid.NewGuid(), TenantId = tenant.Id, BookId = books[2].Id, Barcode = $"{prefix}-3002", Status = CopyStatus.Available, Location = "Tech C1", AcquiredOnUtc = now.AddMonths(-3) },
                new BookCopy { Id = Guid.NewGuid(), TenantId = tenant.Id, BookId = books[3].Id, Barcode = $"{prefix}-4001", Status = CopyStatus.Available, Location = "History D4", AcquiredOnUtc = now.AddMonths(-2) }
            };
            db.BookCopies.AddRange(copies);

            // 2. Members (link member@{subdomain}.org to Olivia Rhye)
            var memberUser = await db.Users.IgnoreQueryFilters()
                .FirstOrDefaultAsync(u => u.TenantId == tenant.Id && u.NormalizedEmail == $"MEMBER@{tenant.Subdomain.ToUpperInvariant()}.ORG");

            var existingMembershipIds = await db.Members.IgnoreQueryFilters()
                .Where(m => m.TenantId == tenant.Id)
                .Select(m => m.MembershipId)
                .ToHashSetAsync();
            var nextSampleMembershipNumber = 101;
            var sampleMembershipIds = new string[3];
            for (var i = 0; i < sampleMembershipIds.Length; i++)
            {
                string membershipId;
                do
                {
                    membershipId = $"MEM-{nextSampleMembershipNumber++:D4}";
                } while (!existingMembershipIds.Add(membershipId));

                sampleMembershipIds[i] = membershipId;
            }

            var members = new[]
            {
                new Member
                {
                    Id = Guid.NewGuid(), TenantId = tenant.Id, UserId = memberUser?.Id,
                    MembershipId = sampleMembershipIds[0], FirstName = "Olivia", LastName = "Rhye",
                    Email = $"member@{tenant.Subdomain}.org", Phone = "555-0141",
                    Status = MemberStatus.Active, JoinedOnUtc = now.AddMonths(-5), ExpiresOnUtc = now.AddMonths(7),
                    CreatedAtUtc = now, UpdatedAtUtc = now
                },
                new Member
                {
                    Id = Guid.NewGuid(), TenantId = tenant.Id,
                    MembershipId = sampleMembershipIds[1], FirstName = "Phoenix", LastName = "Baker",
                    Email = $"phoenix@{tenant.Subdomain}.org", Phone = "555-0142",
                    Status = MemberStatus.Active, JoinedOnUtc = now.AddMonths(-3), ExpiresOnUtc = now.AddMonths(9),
                    CreatedAtUtc = now, UpdatedAtUtc = now
                },
                new Member
                {
                    Id = Guid.NewGuid(), TenantId = tenant.Id,
                    MembershipId = sampleMembershipIds[2], FirstName = "Lana", LastName = "Steiner",
                    Email = $"lana@{tenant.Subdomain}.org", Phone = "555-0143",
                    Status = MemberStatus.Active, JoinedOnUtc = now.AddMonths(-2), ExpiresOnUtc = now.AddMonths(10),
                    CreatedAtUtc = now, UpdatedAtUtc = now
                }
            };
            db.Members.AddRange(members);

            // 3. Borrows (1 active, 1 overdue, 1 returned)
            var loans = new[]
            {
                new Loan
                {
                    Id = Guid.NewGuid(), TenantId = tenant.Id, BookCopyId = copies[0].Id, MemberId = members[0].Id,
                    IssuedOnUtc = now.AddDays(-5), DueOnUtc = now.AddDays(9),
                    Status = LoanStatus.Open, CreatedAtUtc = now.AddDays(-5)
                },
                new Loan
                {
                    Id = Guid.NewGuid(), TenantId = tenant.Id, BookCopyId = copies[2].Id, MemberId = members[1].Id,
                    IssuedOnUtc = now.AddDays(-20), DueOnUtc = now.AddDays(-6),
                    Status = LoanStatus.Open, CreatedAtUtc = now.AddDays(-20)
                },
                new Loan
                {
                    Id = Guid.NewGuid(), TenantId = tenant.Id, BookCopyId = copies[3].Id, MemberId = members[2].Id,
                    IssuedOnUtc = now.AddDays(-18), DueOnUtc = now.AddDays(-4), ReturnedOnUtc = now.AddDays(-5),
                    Status = LoanStatus.Returned, CreatedAtUtc = now.AddDays(-18)
                }
            };
            db.Loans.AddRange(loans);

            // 4. Hold on "The Creative Act" (copies[2] is the only copy and it's borrowed by Phoenix)
            db.Holds.Add(new Hold
            {
                Id = Guid.NewGuid(), TenantId = tenant.Id, BookId = books[1].Id, MemberId = members[2].Id,
                PlacedOnUtc = now.AddDays(-2), Status = HoldStatus.Waiting, CreatedAtUtc = now.AddDays(-2)
            });

            await db.SaveChangesAsync();
        }

        // Clean up synthetic test books and ensure 12 real books with valid ISBNs exist per tenant
        foreach (var tenant in tenants)
        {
            var syntheticBooks = await db.Books.IgnoreQueryFilters()
                .Where(b => b.TenantId == tenant.Id && (b.Title.StartsWith("Riverside Book ") || b.Title.StartsWith("Central Book ")))
                .ToListAsync();
            if (syntheticBooks.Count > 0)
            {
                var synIds = syntheticBooks.Select(b => b.Id).ToList();
                var synCopies = await db.BookCopies.IgnoreQueryFilters().Where(c => synIds.Contains(c.BookId)).ToListAsync();
                var synCopyIds = synCopies.Select(c => c.Id).ToList();
                db.Loans.RemoveRange(db.Loans.IgnoreQueryFilters().Where(l => synCopyIds.Contains(l.BookCopyId)));
                db.Holds.RemoveRange(db.Holds.IgnoreQueryFilters().Where(h => synIds.Contains(h.BookId)));
                db.BookCopies.RemoveRange(synCopies);
                db.Books.RemoveRange(syntheticBooks);
                await db.SaveChangesAsync();
            }

            var realCatalog = new[]
            {
                ("Atomic Habits", "James Clear", "9780735211292", "Avery", 2018, "Non-Fiction"),
                ("Dune", "Frank Herbert", "9780441172719", "Ace", 1965, "Fiction"),
                ("Designing Data-Intensive Applications", "Martin Kleppmann", "9781449373320", "O'Reilly Media", 2017, "Technology"),
                ("1984", "George Orwell", "9780451524935", "Signet Classic", 1949, "Fiction"),
                ("The Pragmatic Programmer", "David Thomas", "9780135957059", "Addison-Wesley", 2019, "Technology"),
                ("Thinking, Fast and Slow", "Daniel Kahneman", "9780374533557", "Farrar, Straus and Giroux", 2011, "Science"),
                ("Project Hail Mary", "Andy Weir", "9780593135204", "Ballantine Books", 2021, "Fiction"),
                ("Deep Work", "Cal Newport", "9781455586691", "Grand Central Publishing", 2016, "Non-Fiction"),
                ("A Brief History of Time", "Stephen Hawking", "9780553380163", "Bantam", 1988, "Science"),
                ("The Psychology of Money", "Morgan Housel", "9780857197689", "Harriman House", 2020, "Non-Fiction"),
                ("To Kill a Mockingbird", "Harper Lee", "9780061120084", "Harper Perennial", 1960, "Fiction"),
                ("Educated", "Tara Westover", "9780399590504", "Random House", 2018, "Biography")
            };

            var existingIsbns = await db.Books.IgnoreQueryFilters()
                .Where(b => b.TenantId == tenant.Id)
                .Select(b => b.Isbn)
                .ToHashSetAsync();

            var prefix = tenant.Subdomain.Equals("central", StringComparison.OrdinalIgnoreCase) ? "CEN" : "RIV";
            var now = DateTime.UtcNow;
            var seq = 4000;
            foreach (var (title, author, isbn, pub, yr, cat) in realCatalog)
            {
                seq += 10;
                if (existingIsbns.Contains(isbn)) continue;
                var book = new Book
                {
                    Id = Guid.NewGuid(),
                    TenantId = tenant.Id,
                    Title = title,
                    Author = author,
                    Isbn = isbn,
                    Publisher = pub,
                    PublicationYear = yr,
                    Category = cat,
                    CreatedAtUtc = now,
                    UpdatedAtUtc = now
                };
                db.Books.Add(book);
                db.BookCopies.Add(new BookCopy
                {
                    Id = Guid.NewGuid(),
                    TenantId = tenant.Id,
                    BookId = book.Id,
                    Barcode = $"{prefix}-{seq}",
                    Status = CopyStatus.Available,
                    Location = "Main Shelf",
                    AcquiredOnUtc = now.AddMonths(-1),
                    RowVersion = Guid.NewGuid().ToByteArray()
                });
            }
            await db.SaveChangesAsync();
        }

        await SeedOneYearReportingDataAsync(db, tenants);
    }

    private static async Task SeedOneYearReportingDataAsync(LibraryDbContext db, IReadOnlyList<Tenant> tenants)
    {
        var now = DateTime.UtcNow;
        var sampleNames = new[]
        {
            ("Aarav", "Sharma"), ("Diya", "Patel"), ("Kabir", "Verma"), ("Meera", "Nair"),
            ("Rohan", "Gupta"), ("Ananya", "Iyer"), ("Vikram", "Rao"), ("Sanya", "Kapoor"),
            ("Arjun", "Menon"), ("Ishita", "Joshi"), ("Karan", "Malhotra"), ("Neha", "Kulkarni")
        };

        // Monthly borrow counts (11 months ago -> current month) for varied histogram bars
        var monthlyBorrowTargets = new[] { 3, 5, 4, 7, 6, 8, 5, 9, 7, 10, 6, 8 };

        foreach (var tenant in tenants)
        {
            var alreadySeeded = await db.Members.IgnoreQueryFilters()
                .AnyAsync(m => m.TenantId == tenant.Id && m.MembershipId == "MEM-0201");
            if (alreadySeeded) continue;

            var copies = await db.BookCopies.IgnoreQueryFilters()
                .Where(c => c.TenantId == tenant.Id && c.Status != CopyStatus.Lost)
                .OrderBy(c => c.Barcode)
                .ToListAsync();
            if (copies.Count == 0) continue;

            var newMembers = new List<Member>();
            for (var i = 0; i < 12; i++)
            {
                var monthsAgo = 11 - i;
                var joinedAt = now.AddMonths(-monthsAgo).AddDays(-((i % 5) + 1));
                var (first, last) = sampleNames[i];
                var m = new Member
                {
                    Id = Guid.NewGuid(),
                    TenantId = tenant.Id,
                    MembershipId = $"MEM-{201 + i:D4}",
                    FirstName = first,
                    LastName = last,
                    Email = $"{first.ToLowerInvariant()}.{last.ToLowerInvariant()}.{201 + i}@{tenant.Subdomain}.org",
                    Phone = $"9876500{101 + i:D3}",
                    Status = MemberStatus.Active,
                    JoinedOnUtc = joinedAt,
                    ExpiresOnUtc = joinedAt.AddYears(1),
                    CreatedAtUtc = joinedAt,
                    UpdatedAtUtc = joinedAt
                };
                newMembers.Add(m);
            }
            db.Members.AddRange(newMembers);

            var loans = new List<Loan>();
            var fines = new List<Fine>();

            for (var i = 0; i < 12; i++)
            {
                var monthsAgo = 11 - i;
                var count = monthlyBorrowTargets[i];
                for (var j = 0; j < count; j++)
                {
                    // Bias copy selection toward earlier indices so Top 10 pie chart has clear leaders
                    var copyIdx = (j * j + i) % copies.Count;
                    var memberIdx = (i + j) % newMembers.Count;
                    var issued = now.AddMonths(-monthsAgo).AddDays(-(j % 12) - 1);
                    var due = issued.AddDays(14);
                    var returned = issued.AddDays(7 + (j % 10));

                    var loan = new Loan
                    {
                        Id = Guid.NewGuid(),
                        TenantId = tenant.Id,
                        BookCopyId = copies[copyIdx].Id,
                        MemberId = newMembers[memberIdx].Id,
                        IssuedOnUtc = issued,
                        DueOnUtc = due,
                        ReturnedOnUtc = returned,
                        Status = LoanStatus.Returned,
                        CreatedAtUtc = issued,
                        RowVersion = Guid.NewGuid().ToByteArray()
                    };
                    loans.Add(loan);

                    if (j % 3 == 0)
                    {
                        var amount = 25m * (1 + ((i + j) % 4));
                        fines.Add(new Fine
                        {
                            Id = Guid.NewGuid(),
                            TenantId = tenant.Id,
                            MemberId = newMembers[memberIdx].Id,
                            BorrowId = loan.Id,
                            Amount = amount,
                            PaidAmount = amount,
                            Currency = "INR",
                            Reason = FineReason.Overdue,
                            Status = FineStatus.Paid,
                            Notes = "Sample 1-year report data",
                            CreatedOnUtc = returned,
                            ResolvedOnUtc = returned,
                            RowVersion = Guid.NewGuid().ToByteArray()
                        });
                    }
                }
            }

            // Add up to 2 currently overdue open loans on available copies
            var availableCopies = copies.Where(c => c.Status == CopyStatus.Available).Take(2).ToList();
            for (var k = 0; k < availableCopies.Count; k++)
            {
                var copy = availableCopies[k];
                copy.Status = CopyStatus.OnLoan;
                var issued = now.AddDays(-(20 + k * 7));
                var due = now.AddDays(-(6 + k * 7));
                loans.Add(new Loan
                {
                    Id = Guid.NewGuid(),
                    TenantId = tenant.Id,
                    BookCopyId = copy.Id,
                    MemberId = newMembers[k].Id,
                    IssuedOnUtc = issued,
                    DueOnUtc = due,
                    Status = LoanStatus.Open,
                    CreatedAtUtc = issued,
                    RowVersion = Guid.NewGuid().ToByteArray()
                });
            }

            db.Loans.AddRange(loans);
            db.Fines.AddRange(fines);
            await db.SaveChangesAsync();
        }
    }
}
