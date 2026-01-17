<script lang="ts">
  import ResultCard from "../lib/components/ResultCard.svelte";
  import CitationList from "../lib/components/CitationList.svelte";
  import {
    verifyClaim,
    checkEntitlement,
    setAuthToken,
    BACKEND_URL,
  } from "../lib/services/verification";

  // State
  let scanning = $state(false);
  let initialized = $state(false);
  let authorized = $state(false);
  let redirectUrl = $state("");
  let userId = $state("");
  let pageOrigin = $state("");
  let freeScansUsed = $state(0);
  let errorMessage = $state("");
  const FREE_SCAN_LIMIT = 3;

  let claimStatus = $state<"verified" | "disputed" | "unverified">(
    "unverified"
  );
  let claimContext = $state("Select text and use the context menu to verify.");
  let confidence = $state(0);

  // Citations from backend
  let citations = $state<
    Array<{
      id: string;
      text: string;
      url: string;
      status: "valid" | "suspicious" | "invalid";
    }>
  >([]);

  // Listen for updates from Background script
  $effect(() => {
    console.log("[SidePanel] Initializing state listener...");

    // Check initial state
    chrome.storage.local.get(
      [
        "selectedClaim",
        "verificationStatus",
        "userEmail",
        "isNewRequest",
        "pageOrigin",
        "freeScansUsed",
      ],
      async (result: { [key: string]: any }) => {
        userId = (result.userEmail as string) || "anonymous-user";
        pageOrigin = (result.pageOrigin as string) || "";
        freeScansUsed = result.freeScansUsed || 0;

        // Check entitlement on load (uses authToken from chrome.storage)
        const entitlement = await checkEntitlement();
        authorized = entitlement.authorized;
        redirectUrl = entitlement.redirectUrl || "";
        // Use user info from entitlement response if available
        if (entitlement.user?.email) {
          userId = entitlement.user.email;
        }
        initialized = true;

        if (result.selectedClaim) {
          if (
            result.isNewRequest &&
            (authorized || freeScansUsed < FREE_SCAN_LIMIT)
          ) {
            // Only scan if it's explicitly a NEW request AND user is authorized OR has trials left
            handleNewClaim(result.selectedClaim as string);
            // Clear the flag so it doesn't re-trigger on next open
            chrome.storage.local.remove(["isNewRequest"]);
          } else {
            // Just display the existing result
            claimContext = `Last research: "${result.selectedClaim.substring(0, 100)}..."`;
          }
        }
      }
    );

    // Listen for changes
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      namespace: string
    ) => {
      if (namespace === "local") {
        if (changes.userEmail || changes.authToken) {
          // Re-check entitlement when auth changes
          checkEntitlement().then((entitlement) => {
            authorized = entitlement.authorized;
            redirectUrl = entitlement.redirectUrl || "";
            if (entitlement.user?.email) {
              userId = entitlement.user.email;
            } else {
              userId = "anonymous-user";
            }
          });
        }

        if (changes.freeScansUsed) {
          freeScansUsed = (changes.freeScansUsed.newValue as number) || 0;
        }

        if (changes.selectedClaim) {
          // If a new claim is set, check if background flagged it as new
          chrome.storage.local.get(["isNewRequest"], (res) => {
            if (
              res.isNewRequest &&
              (authorized || freeScansUsed < FREE_SCAN_LIMIT)
            ) {
              handleNewClaim(changes.selectedClaim!.newValue as string);
              chrome.storage.local.remove(["isNewRequest"]);
            }
          });
        }
        if (changes.pageOrigin) {
          pageOrigin = (changes.pageOrigin.newValue as string) || "";
        }
      }
    };

    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  });

  async function handleNewClaim(text: string) {
    if (!authorized && freeScansUsed >= FREE_SCAN_LIMIT) {
      claimStatus = "unverified";
      claimContext = "Free trial limit reached. Sign up for free to continue!";
      return;
    }

    console.log("[SidePanel] handleNewClaim triggered:", text);
    scanning = true;
    claimContext = `Verifying: "${text.substring(0, 100)}..."`;
    citations = []; // Clear previous citations

    try {
      console.log("[SidePanel] Calling verification service...");
      errorMessage = "";
      const result = await verifyClaim(text);
      console.log("[SidePanel] Result received from service:", result);

      // Check if user needs to sign in
      if (result.redirectUrl) {
        errorMessage = "Please sign in to continue";
        redirectUrl = result.redirectUrl;
        claimStatus = "unverified";
        claimContext = result.context;
        return;
      }

      claimStatus = result.status;
      confidence = result.confidence;
      claimContext = result.context;

      // Map sources to citations
      if (result.sources) {
        citations = result.sources.map((url, index) => {
          // Extract domain for display text
          let label = url;
          try {
            const domain = new URL(url).hostname.replace("www.", "");
            label = domain;
          } catch (e) {}

          return {
            id: String(index),
            text: label,
            url: url,
            status:
              result.status === "verified"
                ? "valid"
                : result.status === "disputed"
                  ? "invalid"
                  : "suspicious",
          };
        });
      }
    } catch (error: any) {
      console.error("[SidePanel] Verification error:", error);
      claimStatus = "unverified";
      confidence = 0;
      // Short, user-friendly error messages
      if (error.message?.includes("Failed to fetch")) {
        errorMessage = "Connection failed";
      } else if (error.message?.includes("401")) {
        errorMessage = "Please sign in";
      } else {
        errorMessage = "Verification failed";
      }
      claimContext = errorMessage;
    } finally {
      scanning = false;
      // Increment free scans for anonymous users
      if (!authorized) {
        freeScansUsed++;
        chrome.storage.local.set({ freeScansUsed });
      }
    }
  }

  function scanPage() {
    if (!authorized) return;
    scanning = true;
    setTimeout(() => {
      scanning = false;
    }, 1500);
  }

  function handleSignIn() {
    chrome.storage.local.set({ manualSignOut: false });
    if (redirectUrl) {
      window.open(redirectUrl, "_blank");
    } else {
      // Default fallback if no redirect URL provided - point to local SaaS app
      // window.open("http://localhost:5174/auth/signin?redirectTo=/app/tools", "_blank");
      window.open(
        "https://www.besmartonsocial.com/auth/signin?redirectTo=/app/tools",
        "_blank"
      );
    }
  }

  async function handleSignOut() {
    // Clear auth token from storage
    chrome.storage.local.remove(["userEmail", "authToken"], async () => {
      chrome.storage.local.set({ manualSignOut: true });
      authorized = false;
      userId = "anonymous-user";
      console.log("[SidePanel] Signed out, authToken cleared");

      // Re-check entitlement (will fail without auth token)
      initialized = false;
      const entitlement = await checkEntitlement();
      authorized = entitlement.authorized;
      redirectUrl = entitlement.redirectUrl || "";
      initialized = true;
    });
  }
</script>

<div
  class="h-screen w-full bg-base-200 p-4 flex flex-col overflow-y-auto font-sans"
>
  <header class="mb-6 flex justify-between items-start">
    <div>
      <h1 class="text-2xl font-bold text-primary">RefChecker</h1>
      <p class="text-xs opacity-75">by BeSmartOnSocial.com</p>
      {#if authorized && userId !== "anonymous-user"}
        <div class="mt-2 flex items-center gap-2">
          <span
            class="text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded-full font-medium truncate max-w-[120px]"
          >
            {userId}
          </span>
          <button
            class="text-[10px] text-error hover:underline font-bold uppercase tracking-tight"
            onclick={handleSignOut}
          >
            Sign Out
          </button>
        </div>
      {/if}
    </div>
    <button
      class="btn btn-sm btn-ghost"
      onclick={scanPage}
      disabled={scanning || !authorized}
    >
      {scanning ? "Scanning..." : "Rescan"}
    </button>
  </header>

  {#if !initialized}
    <div class="flex flex-col gap-4">
      <div class="skeleton h-32 w-full rounded-xl"></div>
      <div class="skeleton h-10 w-full rounded-xl"></div>
      <div class="skeleton h-10 w-full rounded-xl"></div>
    </div>
  {:else}
    {#if errorMessage}
      <div class="alert alert-error mb-4 py-2 text-xs">
        <span>{errorMessage}</span>
        {#if redirectUrl}
          <button class="btn btn-xs btn-ghost" onclick={handleSignIn}>Sign In</button>
        {/if}
      </div>
    {/if}
    <div class="flex flex-col gap-6 h-full">
      <!-- Top Section: Instructions (Visible when no research has occurred yet) -->
      {#if !scanning && claimContext === "Select text and use the context menu to verify."}
        <div class="bg-primary/5 p-4 rounded-xl border border-primary/10">
          <h2 class="text-sm font-bold text-primary mb-1">
            Quick Instructions 💡
          </h2>
          <p class="text-xs opacity-70 leading-relaxed">
            Highlight any claim or citation on this page, right-click, and
            select
            <strong>"RefCheckr: Verify Claim"</strong> to start researching.
          </p>
        </div>
      {/if}

      <!-- Middle Section: Active Verification Result -->
      <div class="flex-1 overflow-y-auto">
        {#if scanning}
          <section class="mb-6">
            <h2 class="text-xs font-bold uppercase opacity-50 mb-2">
              Verifying Claim...
            </h2>
            <div class="flex flex-col gap-2">
              <div class="skeleton h-32 w-full rounded-xl"></div>
              <p class="text-xs text-center opacity-50 animate-pulse">
                AI is currently researching and analyzing sources...
              </p>
            </div>
          </section>
        {:else if (claimStatus && claimStatus !== "unverified") || claimContext !== "Select text and use the context menu to verify."}
          <section class="mb-6">
            <h2 class="text-xs font-bold uppercase opacity-50 mb-2">
              Selected Claim
            </h2>
            <ResultCard
              status={claimStatus}
              {confidence}
              context={claimContext}
            />
          </section>

          <!-- Page Citations -->
          {#if citations.length > 0}
            <section>
              <CitationList {citations} />
            </section>
          {/if}
        {/if}
      </div>

      <!-- Bottom Section: Account Status -->
      {#if userId === "anonymous-user"}
        <div
          class="flex flex-col items-center justify-center gap-4 p-6 bg-base-100 rounded-2xl shadow-xl border border-primary/10 mb-4"
        >
          <div class="text-center">
            <h2 class="text-lg font-bold mb-1">
              {FREE_SCAN_LIMIT - freeScansUsed > 0
                ? "Log In / Sign Up"
                : "Limit Reached 🛑"}
            </h2>
            <p class="text-xs opacity-70">
              {FREE_SCAN_LIMIT - freeScansUsed > 0
                ? `You have ${FREE_SCAN_LIMIT - freeScansUsed} free verifications remaining.`
                : "You've used all your free scans. Sign up for free to continue researching!"}
            </p>
          </div>

          <button
            class="btn btn-primary btn-sm w-full shadow-lg"
            onclick={handleSignIn}
          >
            {FREE_SCAN_LIMIT - freeScansUsed > 0
              ? "Unlock More Features 🛡️"
              : "Sign Up for Free 🛡️"}
          </button>
        </div>
      {:else}
        <div
          class="flex flex-col gap-3 p-5 bg-primary/5 rounded-2xl border border-primary/20 mb-4"
        >
          <div class="flex items-center justify-between">
            <span
              class="text-xs font-bold text-primary uppercase tracking-wider"
              >Pro Status</span
            >
            <span class="badge badge-primary badge-sm font-bold">Active</span>
          </div>
          <p class="text-[11px] opacity-70 leading-relaxed">
            You have unlimited verifications and priority access to our
            web-research agents.
          </p>
        </div>
      {/if}
    </div>
  {/if}

  <div
    class="mt-auto pt-4 text-[10px] opacity-30 text-center uppercase tracking-widest font-bold"
  >
    v1.0.2 - Connected to: {pageOrigin || BACKEND_URL}
  </div>
</div>
