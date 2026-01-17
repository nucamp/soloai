<script lang="ts">
    export let status: "verified" | "disputed" | "unverified" = "unverified";
    export let confidence: number = 0;
    export let context: string = "";

    const statusColors = {
        verified: "alert-success",
        disputed: "alert-error",
        unverified: "alert-warning",
    };

    const statusIcons = {
        verified: "✅",
        disputed: "❌",
        unverified: "⚠️",
    };
</script>

<div class={`alert ${statusColors[status]} shadow-lg mb-4`}>
    <div>
        <h3 class="font-bold text-lg flex items-center gap-2">
            {statusIcons[status]}
            {status.charAt(0).toUpperCase() + status.slice(1)}
        </h3>
        <div class="text-xs opacity-75">Confidence: {confidence}%</div>
    </div>
    <div class="text-sm mt-2">
        {context}
    </div>
</div>
