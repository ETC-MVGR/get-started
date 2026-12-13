<script lang="ts">
  import ClayAuthStage from './ClayAuthStage.svelte';
  import type { ClayManifest } from '../../lib/clay/ClayFramePlayer';

  interface Props {
    manifest: ClayManifest;
  }

  let { manifest }: Props = $props();
</script>

<ClayAuthStage mode="register" {manifest} />
