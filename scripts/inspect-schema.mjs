import postgres from 'postgres';
import { config } from 'dotenv';
config();

const sql = postgres(process.env.DATABASE_URL);

async function inspect() {
   try {
      const table = 'articles';
      console.log(`\nColumns for table: ${table}`);
      const columns = await sql`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = ${table}
      ORDER BY ordinal_position;
    `;
      columns.forEach((c) => {
         console.log(`${c.column_name.padEnd(25)} | ${c.data_type.padEnd(20)} | ${c.is_nullable}`);
      });

      const table2 = 'users';
      console.log(`\nColumns for table: ${table2}`);
      const columns2 = await sql`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = ${table2}
      ORDER BY ordinal_position;
    `;
      columns2.forEach((c) => {
         console.log(`${c.column_name.padEnd(25)} | ${c.data_type.padEnd(20)} | ${c.is_nullable}`);
      });

      process.exit(0);
   } catch (err) {
      console.error(err);
      process.exit(1);
   }
}

inspect();
