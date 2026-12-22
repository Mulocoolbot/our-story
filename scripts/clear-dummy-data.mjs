import dotenv from 'dotenv';
import { neon } from '@neondatabase/serverless';

dotenv.config({ path: '.env.local' });
dotenv.config();

async function main() {
  const args = process.argv.slice(2);
  if (!args.includes('--confirm')) {
    console.warn(
      '[db:clear-content] Aborted: missing --confirm flag.\n' +
        'This script permanently deletes all rows from "exhibits", "rooms", and "wishlist_items".\n' +
        'The "curators" table is NEVER touched so curator accounts remain safe.\n' +
        'To proceed, run:\n' +
        '  npm run db:clear-content -- --confirm'
    );
    process.exit(1);
  }

  const databaseUrl = (process.env.DATABASE_URL ?? '').trim();
  if (!databaseUrl) {
    console.error(
      '[db:clear-content] DATABASE_URL is missing. Configure DATABASE_URL in .env.local before running this script.'
    );
    process.exit(1);
  }

  const sql = neon(databaseUrl);

  try {
    const deletedExhibits = await sql`DELETE FROM exhibits RETURNING id`;
    const deletedRooms = await sql`DELETE FROM rooms RETURNING id`;
    const deletedWishlist = await sql`DELETE FROM wishlist_items RETURNING id`;

    console.info(
      `[db:clear-content] Done.\n` +
        `  - exhibits deleted: ${deletedExhibits.length}\n` +
        `  - rooms deleted: ${deletedRooms.length}\n` +
        `  - wishlist_items deleted: ${deletedWishlist.length}\n` +
        `  - curators table: untouched`
    );
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? err.code
        : undefined;
    if (code === '42P01') {
      console.error(
        '[db:clear-content] One or more target tables do not exist yet. Run `npm run db:push` first.'
      );
    } else {
      const safeMessage =
        err instanceof Error ? err.message : 'Unknown database error.';
      console.error(
        `[db:clear-content] Failed to clear content tables: ${safeMessage}`
      );
    }
    process.exit(1);
  }
}

main();
