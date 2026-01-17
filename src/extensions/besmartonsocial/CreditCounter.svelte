<script lang="ts">
  import { originServer } from "./helper";

  interface Props {
    credits: {totalCredits: number, remainingCredits: number, percentageRemaining: string};
  }

  let { credits }: Props = $props();

  // Create derived values to ensure reactivity
  let percentageRemaining = $derived(credits?.percentageRemaining || '0%');
  let remainingCredits = $derived(credits?.remainingCredits || 0);

  function openCreditsPage() {
    window.open(`${originServer}/app/account/credits`, '_blank');
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="progress-circle"
  id="progress-circle"
  style="--percentage: {percentageRemaining};"
  title="{Math.round(remainingCredits)} credits remaining. Click to buy more."
  onclick={openCreditsPage}
>
  <span class="progress-percentage" id="progress-percentage">{percentageRemaining}</span>
</div>

<style>
  .progress-circle {
    position: relative;
    width: inherit;
    height: inherit;
    border-radius: 50%;
    background: conic-gradient(
      white 0% calc(100% - var(--percentage)),
      green calc(100% - var(--percentage)) 100%
    );
    border: 1px solid green;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .progress-circle:hover {
    cursor: pointer;
  }

  .progress-circle::before {
    content: '';
    position: absolute;
    width: calc(70%);
    height: calc(70%);
    background-color: #ffffff;
    border-radius: 50%;
    border: 1px solid green;
  }

  .progress-percentage {
    position: absolute;
    line-height: 0px;
    font-weight: 700;
    font-size: 9px;
    color: #000;
  }
</style>