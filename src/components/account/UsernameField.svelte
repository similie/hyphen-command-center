<script lang="ts">
  import { Field } from "$components/ui";
  import { _t, MIN_USERNAME_LENGTH, UserApi } from "$lib";
  /** Says at once when someone else has the name. The server checks again. */
  let {
    value = $bindable(""),
    token,
    own = "",
    nobody = false,
    someoneElse = false,
    disabled = false,
    fine = $bindable(true),
  }: {
    value?: string;
    /** The registration, for someone who has no account yet. */
    token?: string;
    /** The name they have now, which is not taken by someone else. */
    own?: string;
    /** On a new install, where nobody can have it yet. */
    nobody?: boolean;
    /** Not yours, so the browser shouldn't offer your own. */
    someoneElse?: boolean;
    disabled?: boolean;
    /** Whether it can be saved. Someone may keep a short name they have. */
    fine?: boolean;
  } = $props();

  let taken = $state(false);
  let left = $state(false);
  const mine = $derived(!!own && value.trim() === own);
  const short = $derived(!mine && value.trim().length < MIN_USERNAME_LENGTH);
  $effect(() => {
    fine = !short && !taken;
  });
  const check = async () => {
    const username = value.trim();
    if (nobody || !username || username === own) return;
    const answer = await new UserApi()
      .valid({ username }, token)
      .catch(() => ({}));
    if (username === value.trim()) taken = answer.username === false;
  };
</script>

<Field
  label={$_t("Username, at least 8 characters")}
  error={taken
    ? $_t("Someone has this username already")
    : short && left
      ? $_t("A username needs at least 8 characters")
      : ""}
>
  {#snippet children(field)}
    <input
      {...field}
      name="username"
      class="control"
      autocomplete={someoneElse ? "off" : "username"}
      autocapitalize="none"
      spellcheck="false"
      {disabled}
      minlength={mine ? undefined : MIN_USERNAME_LENGTH}
      maxlength="150"
      required
      bind:value
      oninput={() => (taken = false)}
      onblur={() => {
        left = true;
        check();
      }}
    />
  {/snippet}
</Field>
