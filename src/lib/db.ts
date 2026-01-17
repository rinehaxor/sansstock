import postgres from 'postgres';

const sql = postgres(import.meta.env.DATABASE_URL, {
   max: 10,
   idle_timeout: 20,
});

export default sql;
