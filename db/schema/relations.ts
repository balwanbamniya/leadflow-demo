import { relations } from "drizzle-orm";
import { activityLogs } from "./activity-logs";
import { appointments } from "./appointments";
import { account, session, user } from "./auth";
import { services, timeOff } from "./business";
import { notes, notifications, tasks } from "./crm";
import { customers } from "./customers";
import { files } from "./files";
import { invoiceItems, invoices } from "./invoices";
import { leads } from "./leads";
import { conversations, messages } from "./messages";
import { payments } from "./payments";
import { quoteItems, quotes } from "./quotes";

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
  assignedLeads: many(leads),
  managedCustomers: many(customers, { relationName: "customer_manager" }),
  customerProfile: many(customers, { relationName: "customer_account" }),
  assignedAppointments: many(appointments),
  sentMessages: many(messages),
  assignedConversations: many(conversations),
  uploadedFiles: many(files),
  activityLogs: many(activityLogs),
}));
export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, { fields: [session.userId], references: [user.id] }),
}));
export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, { fields: [account.userId], references: [user.id] }),
}));
export const customerRelations = relations(customers, ({ one, many }) => ({
  account: one(user, {
    fields: [customers.userId],
    references: [user.id],
    relationName: "customer_account",
  }),
  manager: one(user, {
    fields: [customers.managedBy],
    references: [user.id],
    relationName: "customer_manager",
  }),
  leads: many(leads),
  appointments: many(appointments),
  quotes: many(quotes),
  invoices: many(invoices),
  messages: many(messages),
  conversations: many(conversations),
  files: many(files),
}));
export const leadRelations = relations(leads, ({ one, many }) => ({
  assignee: one(user, { fields: [leads.assignedTo], references: [user.id] }),
  customer: one(customers, {
    fields: [leads.customerId],
    references: [customers.id],
  }),
  service: one(services, {
    fields: [leads.serviceId],
    references: [services.id],
  }),
  quotes: many(quotes),
  appointments: many(appointments),
  files: many(files),
  conversations: many(conversations),
}));
export const appointmentRelations = relations(appointments, ({ one }) => ({
  customer: one(customers, {
    fields: [appointments.customerId],
    references: [customers.id],
  }),
  staff: one(user, { fields: [appointments.staffId], references: [user.id] }),
  service: one(services, {
    fields: [appointments.serviceId],
    references: [services.id],
  }),
  lead: one(leads, { fields: [appointments.leadId], references: [leads.id] }),
}));
export const serviceRelations = relations(services, ({ many }) => ({
  appointments: many(appointments),
}));
export const timeOffRelations = relations(timeOff, ({ one }) => ({
  staff: one(user, { fields: [timeOff.staffId], references: [user.id] }),
}));
export const quoteRelations = relations(quotes, ({ one, many }) => ({
  customer: one(customers, {
    fields: [quotes.customerId],
    references: [customers.id],
  }),
  lead: one(leads, { fields: [quotes.leadId], references: [leads.id] }),
  items: many(quoteItems),
  invoice: one(invoices),
}));
export const quoteItemRelations = relations(quoteItems, ({ one }) => ({
  quote: one(quotes, { fields: [quoteItems.quoteId], references: [quotes.id] }),
}));
export const invoiceRelations = relations(invoices, ({ one, many }) => ({
  customer: one(customers, {
    fields: [invoices.customerId],
    references: [customers.id],
  }),
  quote: one(quotes, { fields: [invoices.quoteId], references: [quotes.id] }),
  items: many(invoiceItems),
  payments: many(payments),
}));
export const invoiceItemRelations = relations(invoiceItems, ({ one }) => ({
  invoice: one(invoices, {
    fields: [invoiceItems.invoiceId],
    references: [invoices.id],
  }),
}));
export const paymentRelations = relations(payments, ({ one }) => ({
  invoice: one(invoices, {
    fields: [payments.invoiceId],
    references: [invoices.id],
  }),
  recorder: one(user, {
    fields: [payments.recordedBy],
    references: [user.id],
  }),
}));
export const messageRelations = relations(messages, ({ one }) => ({
  customer: one(customers, {
    fields: [messages.customerId],
    references: [customers.id],
  }),
  sender: one(user, { fields: [messages.senderId], references: [user.id] }),
  conversation: one(conversations, {
    fields: [messages.conversationId],
    references: [conversations.id],
  }),
}));
export const conversationRelations = relations(
  conversations,
  ({ one, many }) => ({
    customer: one(customers, {
      fields: [conversations.customerId],
      references: [customers.id],
    }),
    lead: one(leads, {
      fields: [conversations.leadId],
      references: [leads.id],
    }),
    assignee: one(user, {
      fields: [conversations.assignedTo],
      references: [user.id],
    }),
    messages: many(messages),
  }),
);
export const fileRelations = relations(files, ({ one }) => ({
  customer: one(customers, {
    fields: [files.customerId],
    references: [customers.id],
  }),
  uploader: one(user, { fields: [files.uploadedBy], references: [user.id] }),
  lead: one(leads, { fields: [files.leadId], references: [leads.id] }),
}));
export const activityLogRelations = relations(activityLogs, ({ one }) => ({
  user: one(user, { fields: [activityLogs.userId], references: [user.id] }),
}));
export const noteRelations = relations(notes, ({ one }) => ({
  author: one(user, { fields: [notes.authorId], references: [user.id] }),
  lead: one(leads, { fields: [notes.leadId], references: [leads.id] }),
  customer: one(customers, {
    fields: [notes.customerId],
    references: [customers.id],
  }),
}));
export const taskRelations = relations(tasks, ({ one }) => ({
  assignee: one(user, { fields: [tasks.assignedTo], references: [user.id] }),
  lead: one(leads, { fields: [tasks.leadId], references: [leads.id] }),
  customer: one(customers, {
    fields: [tasks.customerId],
    references: [customers.id],
  }),
  appointment: one(appointments, {
    fields: [tasks.appointmentId],
    references: [appointments.id],
  }),
}));
export const notificationRelations = relations(notifications, ({ one }) => ({
  user: one(user, { fields: [notifications.userId], references: [user.id] }),
}));
