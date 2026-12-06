"use client";

import { GoogleOAuthProvider } from "@react-oauth/google";
import { AuthProvider } from "./hooks/useAuth";
import { SoundProvider } from "./components/SoundProvider";
import AnalyticsProvider from "./components/AnalyticsProvider";
import StatOverridesLoader from "./components/StatOverridesLoader";
import UsernamePrompt from "./components/UsernamePrompt";

const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;

export default function Providers({ children }: { children: React.ReactNode }) {
  if (!googleClientId) {
    return (
      <AuthProvider>
        <SoundProvider>
          <AnalyticsProvider><StatOverridesLoader /><UsernamePrompt />{children}</AnalyticsProvider>
        </SoundProvider>
      </AuthProvider>
    );
  }

  return (
    <GoogleOAuthProvider clientId={googleClientId}>
      <AuthProvider>
        <SoundProvider>
          <AnalyticsProvider><StatOverridesLoader /><UsernamePrompt />{children}</AnalyticsProvider>
        </SoundProvider>
      </AuthProvider>
    </GoogleOAuthProvider>
  );
}
