<script lang="ts">
  import { Field } from "$components/ui";
  import { _t, UserApi } from "$lib";
  /** Says at once when someone else has the name. The server checks again. */
  let {
    value = $bindable(""),
    token,
    own = "",
  }: {
    value?: string;
    /** The registration, for someone who has no account yet. */
    token?: string;
    /** The name they have now, which is not taken by someone else. */
    own?: string;
  } = $props();

  let taken = $state(false);
  const check = async () => {
    const username = value.trim();
    if (!username || username === own) return;
    const answer = await new UserApi()
      .valid({ username }, token)
      .catch(() => ({}));
    if (username === value.trim()) taken = answer.username === false;
  };
</script>

<Field
  label={$_t("Username, at least 8 characters")}
  error={taken ? $_t("Someone has this username already") : ""}
>
  {#snippet children(field)}
    <input
      {...field}
      name="username"
      class="control"
      autocomplete="username"
      autocapitalize="none"
      spellcheck="false"
      minlength="8"
      maxlength="150"
      required
      bind:value
      oninput={() => (taken = false)}
      onblur={check}
    />
  {/snippet}
</Field>
