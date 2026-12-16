// import { betterAuth, jwt } from "better-auth";
import { MongoClient } from "mongodb";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { jwt } from "better-auth/plugins";
import { betterAuth } from "better-auth";

// The env var name is misspelled on purpose — `.env` and this file agree on
// `BETTETR_AUTH_DB_URL`, so "fixing" only one side breaks the connection.
// Without the var the driver would silently target mongodb://localhost:27017
// (reading and writing a different database), so say so out loud instead.
const dbUrl = process.env.BETTETR_AUTH_DB_URL;

if (!dbUrl) {
  console.error(
    "[auth] BETTETR_AUTH_DB_URL is not set — better-auth is falling back to mongodb://localhost:27017",
  );
}

const client = new MongoClient(dbUrl || "mongodb://localhost:27017");
const db = client.db('rentora');

export const auth = betterAuth({
  plugins: [jwt()],
  
   emailAndPassword: { 
    enabled: true, 
  }, 
  user: {
       additionalFields: {
          role: {
              type: ['customer', 'owner', 'admin'],
              input: true,
              defaultValue: 'customer',
            } ,
            premium: {
type: "boolean",
required: false,
defaultValue: false,
input: false, // security: যাতে কেউ API কল করে নিজেকে premium বানাতে না পারে

},
            // Written from /dashboard/profile via authClient.updateUser().
            phone: {
              type: "string",
              required: false,
              defaultValue: "",
              input: true,
            },
            address: {
              type: "string",
              required: false,
              defaultValue: "",
              input: true,
            },
        }
    },

  socialProviders: {
        google: { 
            clientId: process.env.GOOGLE_CLIENT_ID as string, 
            clientSecret: process.env.GOOGLE_CLIENT_SECRET as string, 
        }, 
    },
  database: mongodbAdapter(db, {
    client,
  }),
});
