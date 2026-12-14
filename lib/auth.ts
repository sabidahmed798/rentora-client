// import { betterAuth, jwt } from "better-auth";
import { MongoClient } from "mongodb";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { jwt } from "better-auth/plugins";
import { betterAuth } from "better-auth";

const client = new MongoClient(process.env.BETTETR_AUTH_DB_URL as string);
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
