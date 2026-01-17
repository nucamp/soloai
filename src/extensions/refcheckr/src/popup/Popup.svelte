<script lang="ts">
  let count = $state(0);

  function increment() {
    count += 1;
  }
</script>

<div class="p-4 w-64 bg-base-100 text-base-content">
  <h1 class="text-xl font-bold mb-2">RefCheckr</h1>
  <p class="mb-4">Verify claims instantly.</p>
  <button class="btn btn-primary" onclick={increment}>
    Clicks: {count}
  </button>
</div>
