// server-only: this module must never be imported by a client component.

/**
 * Provider contract. The domain asks the engine to "send a communication"; the
 * engine picks a provider by channel config. No domain code branches on channel.
 *
 * Future providers: whatsapp_cloud (Meta WhatsApp Business Platform / Cloud API),
 * email, sms. Adding one must not touch the domain.
 */
export interface OutboundMessage {
  channelKind: string;
  identity: string | null; // provider "from"
  to: string | null; // recipient address / phone
  body: string;
  templateKey?: string;
}

export interface SendResult {
  status: "sent" | "delivered" | "failed" | "simulated";
  providerMessageId: string | null;
  simulated: boolean;
  error?: string;
}

export interface CommunicationProvider {
  readonly name: string;
  send(message: OutboundMessage): Promise<SendResult>;
}

/** Dev provider: never contacts a real network. Marks every message simulated. */
export const devProvider: CommunicationProvider = {
  name: "dev",
  async send(_message) {
    return {
      status: "simulated",
      providerMessageId: `dev-${crypto.randomUUID()}`,
      simulated: true,
      error: undefined,
    } satisfies SendResult;
  },
};

export function resolveProvider(providerName: string): CommunicationProvider {
  switch (providerName) {
    case "dev":
      return devProvider;
    case "whatsapp_cloud":
      throw new Error("WhatsApp Cloud provider not configured yet (Phase F).");
    default:
      return devProvider;
  }
}
