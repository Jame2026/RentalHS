import {
  getForms,
  stockForms,
  assetForms,
  getRoomForms,
  updateForms,
  updateRoomForms,
} from "../modules/properties/property.forms";
import { Router } from "express";
import {
  getChoices,
  saveChoices,
} from "../modules/inventory/inventory.choices";
import {
  activateUser,
  deactivateUser,
  getUser,
  getUserPhoto,
  getUsers,
  patchUser,
  postInvitation,
  postPasswordReset,
  postUser,
} from "../modules/users/user.controller";
import {
  downloadWorkbook,
  readSettings,
  saveSettings,
} from "../modules/properties/property.settings";
import {
  getHomepageImage,
  getHomepageSettings,
  getPublicHomepage,
  postHomepageImage,
  putHomepageSettings,
} from "../modules/homepage/homepage.controller";
import {
  getListingInquiries,
  getPublicListing,
  getPublicListingPhoto,
  getPublicListings,
  patchListingInquiry,
  patchRoomListing,
  postPublicListingInquiry,
} from "../modules/listings/listing.controller";
import {
  getLoginImage,
  getLoginPage,
  getLoginPageSettings,
  postLoginImage,
  putLoginPageSettings,
} from "../modules/login-page/login-page.controller";
import {
  getDocumentNumbers,
  putDocumentNumbers,
} from "../modules/document-numbers/document-number.controller";
import { postOrganization } from "../modules/organizations/organization.controller";
import {
  getReport,
  getReportAccess,
  getReportCsv,
  getReports,
} from "../modules/reports";
import { registerViewRoutes } from "./view-routes";
import { handleRequest } from "../errors/error-handler";
import { handlers as authHandlers } from "../modules/auth";
import {
  acceptInvite,
  disable,
  forgotPassword,
  register,
  verifyEmail,
  reset,
} from "../modules/auth/auth.controller";
import {
  getAutomationSettings,
  getBillingResultCsv,
  getContracts,
  getHistory,
  getSummary,
  patchAutomation,
  postGenerate,
  postOverdueApply,
  postOverduePreview,
  postPreview,
} from "../modules/billing";
import {
  listContractsRoute,
  patchCapacity,
  patchContract,
  patchOccupant,
  patchTerms,
  postCheckout,
  postCheckoutPreview,
  postContractInvoice,
  postDocument,
  postEmail,
  postMoveOut,
  postOccupant,
  postRenewal,
  postRevealId,
  postSettlement,
  readAgreementPdf,
  readContract,
  readDocumentFile,
  readInvoicePreview,
  readTerms,
} from "../modules/contracts";
import {
  patchContractAgreement,
  patchContractAgreementTenant,
  postContractAgreement,
  postPublishAgreementTemplate,
  postRefreshContractAgreement,
  postSignedAgreementFile,
  putAgreementDraft,
  readAgreementTemplates,
  readContractAgreement,
  readContractAgreementDoc,
  readContractAgreementPdf,
  readSignedAgreementFile,
  removeContractAgreement,
} from "../modules/agreements";
import {
  getAssignmentHistory,
  getAssignments,
  postMoveIn,
  postTransfer,
  postTransferPreview,
} from "../modules/assignments";
import {
  getActivityLog,
  getActivityLogs,
  getActivityLogsCsv,
} from "../modules/audit-logs/activity.controller";
import { loadRentals } from "../modules/dashboard";
import {
  applyDeposit,
  forfeitDeposit,
  listDepositContracts,
  listDepositsRoute,
  postDepositRecord,
  readDeposit,
  refundDeposit,
  reverseDepositTransaction,
  voidDeposit,
} from "../modules/deposits";
import {
  getDocsAsset,
  getDocsPage,
  getOpenApi,
} from "../modules/docs/docs.controller";
import { getExpenseList, getReceipt } from "../modules/expenses";
import {
  getItem,
  getItemRooms,
  getItems,
  patchItem,
  postAdjustment,
  postArchive as postInventoryArchive,
  postItem,
  postPurchase,
  postRestore as postInventoryRestore,
  postTransferStock,
  postReturnStock,
  postReversal,
  postUsage,
} from "../modules/inventory";
import {
  getInvoiceSettings,
  getInvoiceSettingsProperties,
  patchInvoiceSettings,
  postInvoiceSettingsPreview,
} from "../modules/invoice-settings/controller";
import { generateInvoice } from "../modules/invoices";
import { invoicePdfHandler } from "../modules/invoices/invoice-pdf.controller";
import {
  checkPaymentReference,
  createPayment,
  getPaymentById,
  getPaymentDeskContext,
  getPayments,
  getPaymentTenants,
  postVoidPayment,
} from "../modules/payments";
import {
  getInvoice,
  getInvoices,
  postInvoicePayment,
} from "../modules/invoices/invoice.service";
import {
  postReplacement,
  putReadings,
  readReadings,
} from "../modules/meters/meter.controller";
import {
  getNotificationLog,
  getNotificationLogs,
  getNotificationSettings,
  postRetryFailed,
  postSendAgain,
  putNotificationSettings,
} from "../modules/notifications";
import {
  getExchangeRate,
  putExchangeRate,
} from "../modules/exchange-rates/exchange-rate.controller";
import { putLocale } from "../modules/users/locale.controller";
import {
  deleteAsset,
  patchAsset,
  postAsset,
  postAssetTransfer,
  readPropertyAssets,
} from "../modules/assets";
import {
  deleteFile,
  patchProperty,
  postArchive as postPropertyArchive,
  postFile,
  postProperty,
  postRestore as postPropertyRestore,
  readFile,
  readProperties,
  readProperty,
  removeProperty,
} from "../modules/properties";
import {
  getRoomPhoto,
  patchMaintenance,
  patchRoom,
  postRoom,
  readRoom,
  removeRoom,
} from "../modules/rooms";
import {
  exportTenantLedgerCsv,
  exportTenantLedgerPdf,
  getTenantLedger,
  getTenantLedgerEntry,
  getTenantLedgerSummary,
  postPayment,
} from "../modules/tenant-ledger";
import {
  createTenant,
  getTenant,
  getTenantPhoto,
  listTenants,
  patchTenant,
  patchTenantProfile,
  postRegistration,
  removeTenant,
} from "../modules/tenants";
import { adapt } from "./web-adapter";

export function createApiRouter(): Router {
  const router = Router();
  registerViewRoutes(router);

  router.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Auth.js routes served directly by Express
  router.get(
    "/auth/{*splat}",
    adapt((req: Request) => authHandlers.GET(req as never)),
  );
  router.post(
    "/auth/{*splat}",
    adapt((req: Request) => authHandlers.POST(req as never)),
  );

  // Legacy routes
  router.post("/invoice", adapt(generateInvoice));
  router.post("/rentals", adapt(postRoom));
  router.patch("/rentals/:id", adapt(patchTenant));

  // v1: Auth & Users
  router.post("/v1/auth/register", adapt(register));
  router.post("/v1/auth/forgot-password", adapt(forgotPassword));
  router.post("/v1/auth/reset-password", adapt(reset));
  router.post("/v1/auth/accept-invitation", adapt(acceptInvite));
  router.post("/v1/auth/confirm-email", adapt(verifyEmail));
  router.post("/v1/users/:id/disable", adapt(disable));

  // Sign-in page: public settings and pictures, and their administration.
  router.get("/v1/login-page", adapt(getLoginPage));
  router.get("/v1/login-page/settings", adapt(getLoginPageSettings));
  router.put("/v1/login-page/settings", adapt(putLoginPageSettings));
  router.post("/v1/login-page/images", adapt(postLoginImage));
  router.get("/v1/login-page/images/:id", adapt(getLoginImage));
  // Public Juol homepage settings (similar to login-page).
  router.get("/v1/homepage", adapt(getPublicHomepage));
  router.get("/v1/homepage/settings", adapt(getHomepageSettings));
  router.put("/v1/homepage/settings", adapt(putHomepageSettings));
  router.post("/v1/homepage/images", adapt(postHomepageImage));
  router.get("/v1/homepage/images/:id", adapt(getHomepageImage));

  router.post("/v1/organizations", adapt(postOrganization));
  router.get("/v1/document-numbers", adapt(getDocumentNumbers));
  router.put("/v1/document-numbers", adapt(putDocumentNumbers));
  router.get("/v1/exchange-rate", adapt(getExchangeRate));
  router.put("/v1/exchange-rate", adapt(putExchangeRate));
  router.put("/v1/viewer/locale", adapt(putLocale));

  // User administration: Super Admins and organization owners.
  router.get("/v1/users", adapt(getUsers));
  router.post("/v1/users", adapt(postUser));
  router.get("/v1/users/:id", adapt(getUser));
  router.patch("/v1/users/:id", adapt(patchUser));
  router.get("/v1/users/:id/photo", adapt(getUserPhoto));
  router.post("/v1/users/:id/activate", adapt(activateUser));
  router.post("/v1/users/:id/deactivate", adapt(deactivateUser));
  router.post("/v1/users/:id/invitation", adapt(postInvitation));
  router.post("/v1/users/:id/password-reset", adapt(postPasswordReset));

  // v1: Billing
  router.get("/v1/billing/automation", adapt(getAutomationSettings));
  router.patch("/v1/billing/automation", adapt(patchAutomation));
  router.get("/v1/billing/contracts", adapt(getContracts));
  router.get(
    "/v1/billing/contracts/:id/pdf",
    adapt(invoicePdfHandler("draft")),
  );
  router.post("/v1/billing/generate", adapt(postGenerate));
  router.get("/v1/billing/results/:id/csv", adapt(getBillingResultCsv));
  router.get("/v1/billing/history", adapt(getHistory));
  router.post("/v1/billing/overdue/apply", adapt(postOverdueApply));
  router.post("/v1/billing/overdue/preview", adapt(postOverduePreview));
  router.post("/v1/billing/preview", adapt(postPreview));
  router.get("/v1/billing/summary", adapt(getSummary));

  // v1: Meter readings
  router.get("/v1/meter-readings", adapt(readReadings));
  router.put("/v1/meter-readings", adapt(putReadings));
  router.post("/v1/meters/:id/replacement", adapt(postReplacement));

  // v1: Rental agreement templates & per-contract agreement records
  router.get("/v1/agreement-template", adapt(readAgreementTemplates));
  router.put("/v1/agreement-template/draft", adapt(putAgreementDraft));
  router.post(
    "/v1/agreement-template/publish",
    adapt(postPublishAgreementTemplate),
  );
  router.get("/v1/contracts/:id/agreement-record", adapt(readContractAgreement));
  router.post(
    "/v1/contracts/:id/agreement-record",
    adapt(postContractAgreement),
  );
  router.patch(
    "/v1/contracts/:id/agreement-record",
    adapt(patchContractAgreement),
  );
  router.delete(
    "/v1/contracts/:id/agreement-record",
    adapt(removeContractAgreement),
  );
  router.post(
    "/v1/contracts/:id/agreement-record/files",
    adapt(postSignedAgreementFile),
  );
  router.get(
    "/v1/contracts/:id/agreement-record/files",
    adapt(readSignedAgreementFile),
  );
  router.post(
    "/v1/contracts/:id/agreement-record/refresh",
    adapt(postRefreshContractAgreement),
  );
  router.patch(
    "/v1/contracts/:id/agreement-record/tenant",
    adapt(patchContractAgreementTenant),
  );
  router.get(
    "/v1/contracts/:id/agreement-record/doc",
    adapt(readContractAgreementDoc),
  );
  router.get(
    "/v1/contracts/:id/agreement-record/pdf",
    adapt(readContractAgreementPdf),
  );

  // v1: Contracts
  router.get("/v1/contracts", adapt(listContractsRoute));
  router.get("/v1/contracts/terms", adapt(readTerms));
  router.patch("/v1/contracts/terms", adapt(patchTerms));
  router.get("/v1/contracts/:id", adapt(readContract));
  router.patch("/v1/contracts/:id", adapt(patchContract));
  router.get("/v1/contracts/:id/agreement", adapt(readAgreementPdf));
  router.patch("/v1/contracts/:id/capacity", adapt(patchCapacity));
  router.post("/v1/contracts/:id/checkout/preview", adapt(postCheckoutPreview));
  router.post("/v1/contracts/:id/checkout", adapt(postCheckout));
  router.post("/v1/contracts/:id/deposit", adapt(postSettlement));
  router.post("/v1/contracts/:id/documents", adapt(postDocument));
  router.get(
    "/v1/contracts/:id/documents/:documentId",
    adapt(readDocumentFile),
  );
  router.post("/v1/contracts/:id/email", adapt(postEmail));
  router.get("/v1/contracts/:id/invoices", adapt(readInvoicePreview));
  router.post("/v1/contracts/:id/invoices", adapt(postContractInvoice));
  router.post("/v1/contracts/:id/occupants", adapt(postOccupant));
  router.patch("/v1/contracts/:id/occupants/:occupantId", adapt(patchOccupant));
  router.post(
    "/v1/contracts/:id/occupants/:occupantId/move-out",
    adapt(postMoveOut),
  );
  router.post(
    "/v1/contracts/:id/occupants/:occupantId/reveal-id",
    adapt(postRevealId),
  );
  router.post("/v1/contracts/:id/renew", adapt(postRenewal));

  // v1: Room assignments. Move-out is the contract's checkout.
  router.get("/v1/reports", adapt(getReports));
  router.get("/v1/reports/:key", adapt(getReport));
  router.get("/v1/reports/:key/access", adapt(getReportAccess));
  router.get("/v1/reports/:key/csv", adapt(getReportCsv));
  router.get("/v1/room-assignments", adapt(getAssignments));
  router.post("/v1/room-assignments", adapt(postMoveIn));
  router.get("/v1/room-assignments/history", adapt(getAssignmentHistory));
  router.post("/v1/room-assignments/:id/transfer", adapt(postTransfer));
  router.post(
    "/v1/room-assignments/:id/transfer/preview",
    adapt(postTransferPreview),
  );

  // v1: Deposits
  router.get("/v1/deposits", adapt(listDepositsRoute));
  router.post("/v1/deposits", adapt(postDepositRecord));
  router.get("/v1/deposits/contracts", adapt(listDepositContracts));
  router.get("/v1/deposits/:id", adapt(readDeposit));
  router.post("/v1/deposits/:id/apply", adapt(applyDeposit));
  router.post("/v1/deposits/:id/forfeit", adapt(forfeitDeposit));
  router.post("/v1/deposits/:id/refund", adapt(refundDeposit));
  router.post(
    "/v1/deposits/:id/transactions/:transactionId/reverse",
    adapt(reverseDepositTransaction),
  );
  router.post("/v1/deposits/:id/void", adapt(voidDeposit));

  // v1: Docs
  router.get("/v1/docs", adapt(getDocsPage));
  router.get("/v1/docs/openapi.json", adapt(getOpenApi));
  router.get("/v1/docs/assets/:file", adapt(getDocsAsset));

  // v1: Expenses
  router.get("/v1/expenses", adapt(getExpenseList));
  router.get("/v1/expenses/:id/receipt", adapt(getReceipt));

  // v1: Activity logs
  router.get("/v1/activity-logs", adapt(getActivityLogs));
  router.get("/v1/activity-logs/csv", adapt(getActivityLogsCsv));
  router.get("/v1/activity-logs/:id", adapt(getActivityLog));

  // v1: Notification Logs & Settings
  router.get("/v1/notification-logs", adapt(getNotificationLogs));
  router.post("/v1/notification-logs/retry-failed", adapt(postRetryFailed));
  router.get("/v1/notification-logs/:id", adapt(getNotificationLog));
  router.post("/v1/notification-logs/:id/send-again", adapt(postSendAgain));
  router.get("/v1/settings/notifications", adapt(getNotificationSettings));
  router.put("/v1/settings/notifications", adapt(putNotificationSettings));

  // v1: Inventory
  router.get("/v1/inventory", adapt(getItems));
  router.get("/v1/inventory-options/:id", adapt(getChoices));
  router.patch("/v1/inventory-options/:id", adapt(saveChoices));
  router.post("/v1/inventory", adapt(postItem));
  router.get("/v1/inventory/:id", adapt(getItem));
  router.patch("/v1/inventory/:id", adapt(patchItem));
  router.post("/v1/inventory/:id/adjustments", adapt(postAdjustment));
  router.post("/v1/inventory/:id/archive", adapt(postInventoryArchive));
  router.post(
    "/v1/inventory/:id/movements/:movementId/reverse",
    adapt(postReversal),
  );
  router.post("/v1/inventory/:id/purchases", adapt(postPurchase));
  router.post("/v1/inventory/:id/restore", adapt(postInventoryRestore));
  router.get("/v1/inventory/:id/rooms", adapt(getItemRooms));
  router.post("/v1/inventory/:id/transfers", adapt(postTransferStock));
  router.post(
    "/v1/inventory/:id/movements/:movementId/return",
    adapt(postReturnStock),
  );
  router.post("/v1/inventory/:id/usage", adapt(postUsage));

  // v1: Invoice settings
  router.get("/v1/invoice-settings", adapt(getInvoiceSettingsProperties));
  router.get("/v1/invoice-settings/:id", adapt(getInvoiceSettings));
  router.patch("/v1/invoice-settings/:id", adapt(patchInvoiceSettings));
  router.post(
    "/v1/invoice-settings/:id/preview",
    adapt(postInvoiceSettingsPreview),
  );

  // v1: Invoices & Payments
  router.post("/v1/invoices", adapt(generateInvoice));
  router.get("/v1/invoices", adapt(getInvoices));
  router.get("/v1/invoices/:id", adapt(getInvoice));
  router.post("/v1/invoices/:id/payments", adapt(postInvoicePayment));
  router.get("/v1/invoices/:id/pdf", adapt(invoicePdfHandler("stored")));
  router.get("/v1/payments", adapt(getPayments));
  router.get("/v1/payments/desk-context", adapt(getPaymentDeskContext));
  router.get("/v1/payments/tenants", adapt(getPaymentTenants));
  router.get("/v1/payments/check-reference", adapt(checkPaymentReference));
  router.post("/v1/payments/record", adapt(createPayment));
  router.get("/v1/payments/:id", adapt(getPaymentById));
  router.post("/v1/payments/:id/void", adapt(postVoidPayment));
  router.post(
    "/v1/payments",
    adapt(async (request) => {
      const clone = request.clone();
      const body = await clone.json().catch(() => null);
      if (body && typeof body === "object" && "methods" in body) {
        return createPayment(request);
      }
      return postPayment(request);
    }),
  );

  // v1: Properties
  router.get("/property-forms", adapt(getForms));
  router.patch("/property-forms", adapt(updateForms));
  router.get("/stock-forms", adapt(stockForms.get));
  router.patch("/stock-forms", adapt(stockForms.update));
  router.get("/asset-forms", adapt(assetForms.get));
  router.patch("/asset-forms", adapt(assetForms.update));
  router.get("/room-forms", adapt(getRoomForms));
  router.patch("/room-forms", adapt(updateRoomForms));
  router.get("/properties", adapt(readProperties));
  router.post(
    "/properties",
    adapt((req: Request) => saveSettings(req)),
  );
  router.post(
    "/properties/import",
    adapt((req: Request) => saveSettings(req)),
  );
  router.get(
    "/properties/template",
    adapt((req: Request) => downloadWorkbook(req)),
  );
  router.get("/properties/:id/export", adapt(downloadWorkbook));
  router.get("/properties/:id", adapt(readSettings));
  router.patch("/properties/:id", adapt(saveSettings));
  router.delete("/properties/:id", adapt(removeProperty));
  router.get("/v1/properties", adapt(readProperties));
  router.post("/v1/properties", adapt(postProperty));
  router.get("/v1/properties/:id", adapt(readProperty));
  router.patch("/v1/properties/:id", adapt(patchProperty));
  router.delete("/v1/properties/:id", adapt(removeProperty));
  router.post("/v1/properties/:id/archive", adapt(postPropertyArchive));
  router.post("/v1/properties/:id/restore", adapt(postPropertyRestore));
  router.post("/v1/properties/:id/files", adapt(postFile));
  router.get("/v1/properties/:id/files/:fileId", adapt(readFile));
  router.delete("/v1/properties/:id/files/:fileId", adapt(deleteFile));

  // v1: Assets (Physical Equipment & Furniture)
  router.get("/v1/properties/:propertyId/assets", adapt(readPropertyAssets));
  router.post("/v1/assets", adapt(postAsset));
  router.patch("/v1/assets/:id", adapt(patchAsset));
  router.delete("/v1/assets/:id", adapt(deleteAsset));
  router.post("/v1/assets/:id/transfer", adapt(postAssetTransfer));

  // v1: Rooms
  router.get(
    "/v1/rooms",
    adapt(() =>
      handleRequest(async () =>
        Response.json(await loadRentals(), {
          headers: { "Cache-Control": "no-store" },
        }),
      ),
    ),
  );
  router.post("/v1/rooms", adapt(postRoom));
  router.get("/v1/rooms/:id", adapt(readRoom));
  router.patch("/v1/rooms/:id", adapt(patchRoom));
  router.get("/v1/rooms/:id/photos/:name", adapt(getRoomPhoto));
  router.patch("/v1/rooms/:id/listing", adapt(patchRoomListing));
  router.get("/v1/listings/inquiries", adapt(getListingInquiries));
  router.patch("/v1/listings/inquiries/:id", adapt(patchListingInquiry));
  router.get("/v1/public/listings", adapt(getPublicListings));
  router.get("/v1/public/listings/:roomId", adapt(getPublicListing));
  router.get(
    "/v1/public/listings/:roomId/photo/:name",
    adapt(getPublicListingPhoto),
  );
  router.post(
    "/v1/public/listings/:roomId/inquiries",
    adapt(postPublicListingInquiry),
  );
  router.delete("/v1/rooms/:id", adapt(removeRoom));
  router.patch("/v1/rooms/:id/maintenance", adapt(patchMaintenance));

  // v1: Tenants & Ledger
  router.get("/v1/tenants", adapt(listTenants));
  router.post("/v1/tenants", adapt(createTenant));
  router.post("/v1/tenants/register", adapt(postRegistration));
  router.get("/v1/tenants/photos/:tenantId", adapt(getTenantPhoto));
  router.get("/v1/tenants/:id", adapt(getTenant));
  router.patch("/v1/tenants/:id", adapt(patchTenant));
  router.delete("/v1/tenants/:id", adapt(removeTenant));
  router.patch("/v1/tenants/:id/profile", adapt(patchTenantProfile));
  router.get("/v1/tenants/:id/ledger", adapt(getTenantLedger));
  router.get("/v1/tenants/:id/ledger/summary", adapt(getTenantLedgerSummary));
  router.get("/v1/tenants/:id/ledger/export/csv", adapt(exportTenantLedgerCsv));
  router.get("/v1/tenants/:id/ledger/export/pdf", adapt(exportTenantLedgerPdf));
  router.get("/v1/tenants/:id/ledger/:entryId", adapt(getTenantLedgerEntry));

  return router;
}
