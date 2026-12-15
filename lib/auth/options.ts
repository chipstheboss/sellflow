import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import { identityAdapter } from "@/repositories/identity";

export function googleConfigured() {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.NEXTAUTH_SECRET);
}

export const sessionMaxAge = 8 * 60 * 60;

export function sessionCookie() {
  const secure = Boolean(process.env.NEXTAUTH_URL?.startsWith("https://"));
  return {
    name: `${secure ? "__Secure-" : ""}next-auth.session-token`,
    options: { httpOnly: true, sameSite: "lax" as const, path: "/", secure },
  };
}

export const authOptions: NextAuthOptions = {
  adapter: identityAdapter,
  secret: process.env.NEXTAUTH_SECRET || undefined,
  providers: googleConfigured() ? [GoogleProvider({
    clientId: process.env.GOOGLE_CLIENT_ID!,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    checks: ["pkce", "state", "nonce"],
  })] : [],
  pages: { signIn: "/connexion", error: "/connexion" },
  session: { strategy: "database", maxAge: sessionMaxAge, updateAge: 60 * 60 },
  cookies: { sessionToken: sessionCookie() },
  callbacks: {
    signIn({ account, profile }) {
      return account?.provider === "google" &&
        Boolean(profile?.email && "email_verified" in profile && profile.email_verified === true);
    },
    session({ session, user }) {
      session.user.id = user.id;
      return session;
    },
  },
};
