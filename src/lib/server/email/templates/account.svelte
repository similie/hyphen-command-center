<script lang="ts">
  import { type SiteConfig } from "$lib";
  import {
    Text,
    Button,
    Html,
    Heading,
    Body,
    Container,
    Head,
  } from "svelte-email-tailwind";
  export let config: SiteConfig;
  export let name: string;
  export let username: string;
  export let href: string = config?.applicationURL || "https://similie.org";
</script>

<Html lang="en">
  <Head />
  <Body>
    <Container>
      <Heading class="text-cyan-500 text-2xl"
        >{name || "Similie User"},</Heading
      >
      <Text
        >{"Thank you for using" +
          " " +
          (config?.siteName || "Similie Services")}.</Text
      >

      <Text>
        You had a new account created for you on
        {config?.siteName || "Similie Services"}. Click the link below to
        choose your password. The link works once, for 7 days.
      </Text>

      <Text>
        Username: {username}
      </Text>

      <Button class="bg-cyan-600 p-2 rounded-2xl text-[#fff]" {href}
        >{"Choose your password"}</Button
      >
    </Container>
  </Body>
</Html>
