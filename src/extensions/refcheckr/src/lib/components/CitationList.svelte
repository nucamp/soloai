<script lang="ts">
    export let citations: Array<{
        id: string;
        text: string;
        url?: string;
        status: "valid" | "suspicious" | "invalid";
    }> = [];
</script>

<div class="space-y-2">
    <h3 class="font-bold text-sm text-base-content/70 uppercase">
        Citations Found ({citations.length})
    </h3>

    {#if citations.length === 0}
        <div class="text-sm text-base-content/50 italic">
            No citations detected yet.
        </div>
    {:else}
        <ul class="menu bg-base-200 w-full rounded-box p-2">
            {#each citations as citation}
                <li>
                    <a
                        href={citation.url || "#"}
                        target="_blank"
                        class="flex justify-between items-start gap-2"
                    >
                        <span class="flex-1 truncate text-xs"
                            >{citation.text}</span
                        >
                        {#if citation.status === "valid"}
                            <span class="badge badge-success badge-xs"
                                >Valid</span
                            >
                        {:else if citation.status === "suspicious"}
                            <span class="badge badge-warning badge-xs"
                                >Suspicious</span
                            >
                        {:else}
                            <span class="badge badge-error badge-xs"
                                >Invalid</span
                            >
                        {/if}
                    </a>
                </li>
            {/each}
        </ul>
    {/if}
</div>
