<script lang="ts">
  import { appFileBase, type UUID } from "$lib";
  import { ImageOutline, UserSolid } from "flowbite-svelte-icons";
  /** The picture of a person, or with `square` of anything else. */
  let {
    avatar,
    size = "lg",
    square = false,
  }: { avatar?: string | UUID; size?: "md" | "lg"; square?: boolean } = $props();
  const look = $derived(
    `${size === "md" ? "size-10" : "size-20"} ${square ? "rounded-lg" : "rounded-full"}`,
  );
</script>

{#if avatar}
  <img
    class="{look} object-cover"
    src={appFileBase(avatar as UUID, { size: "md" })}
    alt=""
  />
{:else}
  <span class="grid place-items-center bg-tint text-muted {look}" aria-hidden="true">
    {#if square}<ImageOutline class="size-8" />{:else}<UserSolid class="size-8" />{/if}
  </span>
{/if}
