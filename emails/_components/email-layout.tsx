import {
  Body,
  Button,
  Container,
  Head,
  Hr,
  Html,
  Img,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import type { ReactNode } from "react";

/** The sending business, from settings — every email is branded as the business, not as LeadFlow. */
export type EmailBrand = {
  name: string;
  logoUrl?: string | null;
  address?: string | null;
  email?: string | null;
  phone?: string | null;
};

const bodyStyle = { fontFamily: "sans-serif", backgroundColor: "#f4f4f5" };
const containerStyle = {
  backgroundColor: "#ffffff",
  padding: "32px",
  borderRadius: "8px",
};
const brandStyle = { fontSize: "18px", fontWeight: 700, margin: "0 0 16px" };
const footerStyle = { color: "#71717a", fontSize: "12px", lineHeight: "18px" };
const buttonStyle = {
  backgroundColor: "#1e3a5f",
  color: "#ffffff",
  padding: "12px 20px",
  borderRadius: "6px",
  textDecoration: "none",
};

export function EmailLayout({
  brand,
  preview,
  children,
  signOff = true,
}: {
  brand: EmailBrand;
  preview: string;
  children: ReactNode;
  /** Off when the body already carries a signature (e.g. a drafted follow-up). */
  signOff?: boolean;
}) {
  const contact = [brand.address, brand.email, brand.phone].filter(Boolean);

  return (
    <Html>
      <Head />
      <Preview>{preview}</Preview>
      <Body style={bodyStyle}>
        <Container style={containerStyle}>
          {brand.logoUrl ? (
            <Img
              src={brand.logoUrl}
              alt={brand.name}
              width="48"
              height="48"
              style={{ objectFit: "contain", marginBottom: "12px" }}
            />
          ) : null}
          <Text style={brandStyle}>{brand.name}</Text>
          {children}
          {signOff ? <Text>— The {brand.name} team</Text> : null}
          {contact.length > 0 ? (
            <>
              <Hr />
              <Text style={footerStyle}>{contact.join(" · ")}</Text>
            </>
          ) : null}
        </Container>
      </Body>
    </Html>
  );
}

export function EmailButton({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Section style={{ margin: "8px 0 16px" }}>
      <Button href={href} style={buttonStyle}>
        {children}
      </Button>
    </Section>
  );
}
