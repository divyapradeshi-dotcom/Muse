# 07 | Build Database: Build it

_Run after claiming the database (npx create-db@latest), putting DATABASE_URL in .env, and installing the Prisma skills (npx prisma@latest init) if you haven't yet._

---

Create the database we planned using the prisma skills, exactly as written in our data model document, in one first migration.

Then move the sample chats into it as development data for my account and read them from the database instead of the sample file, so each user only ever sees their own. If anything we planned doesn't fit Prisma, ask me before changing it.
