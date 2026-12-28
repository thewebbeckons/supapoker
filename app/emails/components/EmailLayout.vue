<script setup lang="ts">
defineProps<{
  title: string;
  preview: string;
  actionLabel: string;
  actionUrl: string;
  appUrl: string;
  userEmail?: string;
  note?: string;
}>();

const sansStack =
  "'Geist', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const monoStack =
  "'Geist Mono', ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, 'Liberation Mono', monospace";

const bodyStyle = {
  margin: "0",
  padding: "0",
  backgroundColor: "#08080a",
  fontFamily: sansStack,
};

const containerStyle = {
  maxWidth: "560px",
  margin: "0 auto",
  padding: "32px 12px",
};

const panelStyle = {
  width: "100%",
  borderCollapse: "collapse" as const,
  backgroundColor: "#0d0e0f",
  border: "1px solid #232428",
  borderTop: "2px solid #4087fd",
};

const mastheadStyle = {
  padding: "18px 28px",
  backgroundColor: "#111214",
  borderBottom: "1px solid #232428",
};

const brandStyle = {
  margin: "0",
  color: "#ededf0",
  fontFamily: sansStack,
  fontSize: "15px",
  fontWeight: "500",
  lineHeight: "1.25",
  letterSpacing: "-0.02em",
};

const contentStyle = {
  padding: "32px 28px 28px",
};

const recipientStyle = {
  margin: "0 0 10px",
  color: "#74747e",
  fontFamily: monoStack,
  fontSize: "12px",
  fontWeight: "400",
  lineHeight: "1.5",
  wordBreak: "break-all" as const,
};

const headingStyle = {
  margin: "0 0 18px",
  color: "#ededf0",
  fontFamily: sansStack,
  fontSize: "28px",
  fontWeight: "400",
  lineHeight: "1.15",
  letterSpacing: "-0.04em",
};

const actionWrapStyle = {
  margin: "24px 0 22px",
};

const buttonStyle = {
  backgroundColor: "#e9eaed",
  border: "1px solid #ededf0",
  borderRadius: "0",
  color: "#0c0d10",
  fontFamily: sansStack,
  fontSize: "14px",
  fontWeight: "500",
  padding: "11px 18px",
};

const noteTextStyle = {
  margin: "0 0 22px",
  paddingLeft: "12px",
  borderLeft: "2px solid #4087fd",
  color: "#8e8e98",
  fontFamily: sansStack,
  fontSize: "13px",
  lineHeight: "1.6",
};

const fallbackStyle = {
  margin: "0",
  paddingTop: "18px",
  borderTop: "1px solid #1a1b1e",
  color: "#74747e",
  fontFamily: sansStack,
  fontSize: "12px",
  lineHeight: "1.6",
};

const linkStyle = {
  color: "#6ea4fe",
  fontFamily: monoStack,
  fontSize: "11px",
  textDecoration: "underline",
  wordBreak: "break-all" as const,
};

const footerStyle = {
  margin: "18px 12px 0",
  color: "#74747e",
  fontFamily: sansStack,
  fontSize: "12px",
  lineHeight: "1.6",
  textAlign: "center" as const,
};

const footerLinkStyle = {
  color: "#babac3",
  textDecoration: "underline",
};
</script>

<template>
  <EHtml lang="en">
    <EHead>
      <title>{{ title }}</title>
      <meta name="color-scheme" content="dark">
      <meta name="supported-color-schemes" content="dark">
      <EStyle>
        @media only screen and (max-width: 600px) {
          .email-container { padding: 12px 8px !important; }
          .email-masthead { padding: 16px !important; }
          .email-content { padding: 24px 16px 20px !important; }
          .email-heading { font-size: 24px !important; }
        }
      </EStyle>
    </EHead>
    <EPreview>{{ preview }}</EPreview>
    <EBody :style="bodyStyle">
      <EContainer class="email-container" :style="containerStyle">
        <table role="presentation" cellspacing="0" cellpadding="0" border="0" :style="panelStyle">
          <tbody>
            <tr>
              <td class="email-masthead" :style="mastheadStyle">
                <p :style="brandStyle">
                  SupaPoker
                </p>
              </td>
            </tr>
            <tr>
              <td class="email-content" :style="contentStyle">
                <p v-if="userEmail" :style="recipientStyle">
                  {{ userEmail }}
                </p>
                <EHeading class="email-heading" as="h1" :style="headingStyle">
                  {{ title }}
                </EHeading>

                <slot />

                <p :style="actionWrapStyle">
                  <EButton :href="actionUrl" target="_blank" :style="buttonStyle">
                    {{ actionLabel }}
                  </EButton>
                </p>

                <p v-if="note" :style="noteTextStyle">
                  {{ note }}
                </p>

                <p :style="fallbackStyle">
                  Button not working? Copy and paste this link:<br>
                  <a :href="actionUrl" target="_blank" :style="linkStyle">{{ actionUrl }}</a>
                </p>
              </td>
            </tr>
          </tbody>
        </table>

        <p :style="footerStyle">
          Sent by <a :href="appUrl" target="_blank" :style="footerLinkStyle">SupaPoker</a>.
          From request to merged code.
        </p>
      </EContainer>
    </EBody>
  </EHtml>
</template>
