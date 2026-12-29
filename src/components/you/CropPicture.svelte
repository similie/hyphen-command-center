<script lang="ts">
  import { Button, Dialog, Field, Message } from "$components/ui";
  import {
    _t,
    ApplicationDocumentApi,
    type ApplicationDocumentModel,
    type UserRoles,
  } from "$lib";
  import Cropper, { type CropArea } from "svelte-easy-crop";
  /** Choose a picture, move it into the frame, and keep that part. */
  let {
    open = $bindable(false),
    title,
    role,
    onpicture,
  }: {
    open?: boolean;
    title: string;
    role?: UserRoles;
    onpicture: (picture: ApplicationDocumentModel) => void;
  } = $props();

  let address = $state("");
  let name = "";
  let zoom = $state(1);
  let crop = $state({ x: 0, y: 0 });
  let part: CropArea | undefined;
  let busy = $state(false);
  let problem = $state("");

  /** The cropper itself only knows a mouse and fingers. */
  const named = (frame: HTMLElement) => {
    const picture = frame.querySelector("[role=button]");
    picture?.setAttribute("role", "application");
    picture?.setAttribute(
      "aria-label",
      $_t("The picture in its frame. The arrow keys move it."),
    );
  };
  const move = (event: KeyboardEvent & { currentTarget: HTMLElement }) => {
    const way = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[event.key];
    const frame = event.currentTarget;
    const [picture, area] = [".svelte-easy-crop-image", ".svelte-easy-crop-area"].map(
      (part) => frame.querySelector(part)?.getBoundingClientRect(),
    );
    if (!way || !picture || !area) return;
    event.preventDefault();
    // No further than its own edge.
    const within = (at: number, room: number) =>
      Math.min(room / 2, Math.max(-room / 2, at));
    crop = {
      x: within(crop.x + way[0] * 8, picture.width - area.width),
      y: within(crop.y + way[1] * 8, picture.height - area.height),
    };
  };

  const forget = () => {
    if (address) URL.revokeObjectURL(address);
    address = "";
    problem = "";
    zoom = 1;
    crop = { x: 0, y: 0 };
  };
  $effect(() => {
    if (!open) forget();
  });

  const choose = async (file?: File) => {
    if (!file) return;
    forget();
    const at = URL.createObjectURL(file);
    try {
      const picture = new Image();
      picture.src = at;
      await picture.decode();
      name = file.name.replace(/\.[^.]*$/, "");
      address = at;
    } catch {
      URL.revokeObjectURL(at);
      problem = $_t("This file is not a picture the browser can open.");
    }
  };

  /** More pixels than this never show. */
  const MOST = 1024;
  const cut = async () => {
    const picture = new Image();
    picture.src = address;
    await picture.decode();
    const { x, y, width, height } = part!;
    const size = Math.min(1, MOST / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * size);
    canvas.height = Math.round(height * size);
    const pen = canvas.getContext("2d")!;
    // A JPEG has no see-through parts: they would turn black.
    pen.fillStyle = "white";
    pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(picture, x, y, width, height, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((done) =>
      canvas.toBlob(done, "image/jpeg", 0.9),
    );
    if (!blob) throw new Error("The picture could not be cut");
    return new File([blob], `${name}.jpg`, { type: "image/jpeg" });
  };
  const keep = async () => {
    busy = true;
    problem = "";
    try {
      const saved = await new ApplicationDocumentApi().upload(
        [await cut()],
        undefined,
        role,
      );
      if ("error" in saved || !saved[0]) throw new Error("Not stored");
      onpicture(saved[0]);
      open = false;
    } catch (error) {
      console.error("Error saving a picture:", error);
      problem = $_t("The picture was not saved. Try again in a moment.");
    } finally {
      busy = false;
    }
  };
</script>

<Dialog bind:open keep {title}>
  <div class="grid gap-5">
    <Field label={address ? $_t("Another picture") : $_t("Picture")}>
      {#snippet children(attributes)}
        <input
          {...attributes}
          class="control"
          type="file"
          accept="image/*"
          disabled={busy}
          onchange={(event) => choose(event.currentTarget.files?.[0])}
        />
      {/snippet}
    </Field>
    {#if address}
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div
        class="relative h-64 overflow-hidden rounded-lg bg-ground"
        {@attach named}
        onkeydown={move}
      >
        <Cropper
          tabindex={0}
          image={address}
          aspect={1}
          bind:crop
          bind:zoom
          oncropcomplete={({ pixels }) => (part = pixels)}
        />
      </div>
      <Field label={$_t("Size")} hint={$_t("Drag the picture to move it.")}>
        {#snippet children(attributes)}
          <input
            {...attributes}
            class="w-full accent-brand"
            type="range"
            min="1"
            max="3"
            step="0.05"
            bind:value={zoom}
          />
        {/snippet}
      </Field>
    {/if}
    {#if problem}<Message kind="problem" title={problem} />{/if}
  </div>
  {#snippet footer()}
    <Button onclick={() => (open = false)}>{$_t("Cancel")}</Button>
    <Button kind="main" {busy} disabled={!address} onclick={keep}
      >{$_t("Use this picture")}</Button
    >
  {/snippet}
</Dialog>
