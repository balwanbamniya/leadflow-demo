import { PasswordForm } from "@/components/account/password-form";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getBusinessSettings } from "@/lib/business";
import { getPortalCustomer } from "@/lib/customer-profile";
import { PortalProfileForm } from "../_components/portal-profile-form";

export default async function PortalSettingsPage() {
  const [{ user, customer }, business] = await Promise.all([
    getPortalCustomer(),
    getBusinessSettings(),
  ]);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Client portal"
        title="Your details"
        description={`How ${business.name} reaches you, and your sign-in.`}
      />
      {customer ? (
        <Card>
          <CardHeader>
            <CardTitle>Profile & notifications</CardTitle>
          </CardHeader>
          <CardContent>
            <PortalProfileForm
              businessName={business.name}
              values={{
                name: user.name,
                email: user.email,
                phone: customer.phone,
                emailNotifications: customer.emailNotifications,
                whatsappOptIn: Boolean(customer.whatsappOptInAt),
              }}
            />
          </CardContent>
        </Card>
      ) : (
        <p className="text-sm text-muted-foreground">
          Verify your email to manage your details.
        </p>
      )}
      <Card>
        <CardHeader>
          <CardTitle>Password</CardTitle>
        </CardHeader>
        <CardContent>
          <PasswordForm />
        </CardContent>
      </Card>
    </div>
  );
}
