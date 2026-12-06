import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { tauriCompatibleFetch } from "@/lib/tauri"
import { hasRemoteApi, remoteApiUrl } from "@/lib/api-client"

let browserClient: SupabaseClient | undefined

export function getSupabaseBrowserClient(): SupabaseClient {
  if (browserClient) return browserClient
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !anon) {
    const disabledErr = new Error("Authentication is disabled in this environment.")
    const disabled: any = {
      _disabled: true,
      async rpc() {
        return { data: null, error: disabledErr }
      },
      functions: {
        async invoke() {
          return { data: null, error: disabledErr }
        },
      },
      auth: {
        async getSession() {
          return { data: { session: null }, error: null }
        },
        onAuthStateChange(_cb: any) {
          return { data: { subscription: { unsubscribe() {} } } }
        },
        async signInWithPassword() {
          return { data: null, error: disabledErr }
        },
        async signUp() {
          return { data: null, error: disabledErr }
        },
        async signOut() {
          return { error: null }
        },
        async signInWithOAuth() {
          return { data: null, error: disabledErr }
        },
        async getUser() {
          return { data: { user: null }, error: null }
        },
        async resetPasswordForEmail() {
          return { data: null, error: disabledErr }
        },
        async updateUser() {
          return { data: { user: null }, error: disabledErr }
        },
        async getUserIdentities() {
          return { data: { identities: [] }, error: null }
        },
        async linkIdentity() {
          return { data: null, error: disabledErr }
        },
        async unlinkIdentity() {
          return { error: disabledErr }
        },
      },
    }
    browserClient = disabled as SupabaseClient
    return browserClient
  }

  browserClient = createClient(url, anon, {
    global: {
      fetch: tauriCompatibleFetch,
    },
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: "pkce",
    },
  })
  return browserClient
}

export async function deleteCurrentUserAccount(supabase: SupabaseClient): Promise<void> {
  const { data: sessionData } = await supabase.auth.getSession()
  const token = sessionData.session?.access_token
  if (!token) {
    throw new Error("No session token. Please sign in again.")
  }

  const { error: rpcError } = await supabase.rpc("delete_user")
  if (!rpcError) return

  const rpcMsg = (rpcError.message || "").toLowerCase()
  const isMissingRpc =
    rpcError.code === "PGRST202" ||
    rpcError.code === "42883" ||
    /function.*delete_user|could not find the function/.test(rpcMsg)

  if (!isMissingRpc) {
    throw new Error(rpcError.message || "Failed to delete user account.")
  }

  const { error: fnError } = await supabase.functions.invoke("delete-account", {
    method: "POST",
  })
  if (!fnError) return

  if (hasRemoteApi()) {
    const res = await tauriCompatibleFetch(remoteApiUrl("/api/account/delete"), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      throw new Error(body.error || `Delete failed with status ${res.status}`)
    }
    return
  }

  throw new Error(
    "Account deletion requires the Supabase `delete_user` SQL RPC (or `delete-account` Edge Function) to be deployed in your Supabase project."
  )
}

export const AUTH_ENABLED = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
)
