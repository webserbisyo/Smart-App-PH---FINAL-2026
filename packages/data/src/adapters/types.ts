// One interface per area, named exactly like the rows in docs/api.md. The mock implements every row; the API
// adapter for each area comes in phase 4.
import type {
  AiReading,
  ReadSetupInput,
  ActivityGroup,
  ActivityPage,
  ActivityToday,
  ActivityWho,
  AddMemberInput,
  AddMemberListInput,
  AddMemberListResult,
  AdjustStampsInput,
  AdminLead,
  AdminOfflineDevices,
  AdminPaymentList,
  AdminShopDetail,
  AdminInbox,
  AdminShopList,
  AdminToday,
  AnswerAskInput,
  ArmDeviceInput,
  ArmedDevice,
  Ask,
  AskHelper,
  AskInput,
  Availability,
  BillingNoteInput,
  BoardItem,
  BoardOrder,
  BoardSoldOutInput,
  BoardStepInput,
  BookingRules,
  BulkItemsInput,
  BulkItemsResult,
  CashierLimitInput,
  Category,
  CategoryDraft,
  ChatSummary,
  CheckMemberListInput,
  ClaimCancelReason,
  CleanupKind,
  CleanupPreview,
  CloseShopInput,
  ConfirmUploadResult,
  ContentVersion,
  AddStockInput,
  CountStockInput,
  StockBook,
  StopStockInput,
  CountDrawerInput,
  CountedDrawer,
  CounterChange,
  CreateClientInput,
  CreateExportInput,
  CreateOwnerOrderInput,
  CustomerAddress,
  CustomerPage,
  DataExport,
  DayLoad,
  DeleteShopInput,
  DeliverySettings,
  DeviceLink,
  DeviceLinkInput,
  EmailLinkInput,
  LinkEmailed,
  DrawerDetail,
  DrawerMoveInput,
  DrawersPage,
  EditMemberInput,
  EditOrderInput,
  ExtendDaysInput,
  FilePictures,
  FilePicturesInput,
  FilesDownload,
  FirstPin,
  FoundMember,
  GiveBackLimitNow,
  GiveLaterInput,
  HomePeriodData,
  HomeRange,
  HomeSummary,
  HomeTrends,
  HoursSettings,
  ItemCost,
  ItemDraft,
  ItemStatus,
  KitchenBoard,
  LatLng,
  LeadIdInput,
  LineMadeInput,
  ListAdminPaymentsInput,
  ListAdminShopsInput,
  ListCustomersInput,
  MemberAccount,
  MemberDetail,
  MemberListCheck,
  MembersOverview,
  MoneySentInput,
  MyDetailsInput,
  MyDrawer,
  MyEmailInput,
  MyLogin,
  MyPinInput,
  MyShop,
  NewsOverview,
  NewsTestInput,
  NotificationPrefs,
  NotYetInput,
  OfflineDevices,
  OfflineHeartbeatInput,
  OfflinePack,
  OfflineSaleUpload,
  OfflineUploadAnswer,
  Ok,
  OpenDrawerInput,
  OpenState,
  DeletedSet,
  OptionGroupDraft,
  OrderingSettings,
  OrderPayload,
  OrderRating,
  OrderReceipt,
  OrderRow,
  OrderStatus,
  OrderType,
  OwnerAvatar,
  OwnerClaim,
  OwnerItem,
  OwnerNews,
  OwnerOnboarding,
  OwnerOptionGroup,
  OwnerOrder,
  OwnerOrderCreated,
  OwnerOrderPayload,
  OwnerProfile,
  OwnerQuote,
  OwnerSettings,
  OwnerVariantTemplate,
  PauseMode,
  Payment,
  PaymentMethod,
  PaymentSettings,
  PersonInput,
  PinInput,
  PinLoginInput,
  PinLoginResult,
  PinSettings,
  PinSetupInput,
  PinYesInput,
  Plan,
  ReceiptSettings,
  SaveReceiptInput,
  PlatformSetup,
  PreviewToken,
  PublicShop,
  PublishStorefrontInput,
  PushSettings,
  Quote,
  RecordPlanPaymentInput,
  RegisterShopInput,
  PutBackResult,
  RemoveVariantTemplateResult,
  ReturnItemsInput,
  ReviewPlanPaymentInput,
  RewardClaim,
  SalesData,
  SalesExport,
  SalesExportInput,
  SalesWeek,
  SaveCostsInput,
  SaveGoalInput,
  SaveNewsInput,
  SaveProfileInput,
  SaveStorefrontDraftInput,
  SaveVariantTemplateInput,
  SaveVariantTemplateResult,
  Schedule,
  FirstPasswordInput,
  SendBillingNoteInput,
  SendBillingPhotoInput,
  SendCodeResult,
  SetDiscountInput,
  SetOfflineSalesInput,
  SetPlanNextInput,
  SetShopLinkInput,
  SetShopPlanInput,
  ShopLink,
  ChangeShopLinkInput,
  SetTestShopInput,
  SetTrackingInput,
  SetupQrConfirmInput,
  SetupQrUploadInput,
  ShopFacts,
  ShopIdInput,
  ShopNewsItem,
  Showcase,
  SignupLeadInput,
  PlanOffer,
  SignupLeadResult,
  SortOrderInput,
  StaffDoor,
  StampCardImpact,
  PointsDraft,
  StampCardSettings,
  StampCardStatus,
  StarterPin,
  StartSupportInput,
  StorageSummary,
  StoredFileIdsInput,
  StoredFileList,
  StorefrontDraftState,
  SubmitPlanPaymentInput,
  SupportEnd,
  SupportSession,
  Team,
  TeamPerson,
  TestPlanInput,
  TrackingSummary,
  TrackInput,
  UndoApprovalInput,
  UploadKind,
  UploadResult,
  UseHereInput,
  VoidPlanPaymentInput,
  MemberVoucher,
  OwnerVouchers,
  VoucherInput,
} from '@smartapp/core';

export interface PlacedOrder {
  orderId: string;
  orderNo: number;
  token: string;
}

export interface ProofUpload {
  uploadUrl: string;
  path: string;
}

export interface StorefrontAdapter {
  getStorefront(input: { slug: string }): Promise<PublicShop | null>;
  getStorefrontPreview(input: { slug: string; previewToken: string }): Promise<PublicShop>;
  quoteOrder(input: { slug: string; payload: OrderPayload }): Promise<Quote>;
  // The vouchers this member can use now; empty when nobody is logged in (T241).
  getMyVouchers(input: { slug: string }): Promise<MemberVoucher[]>;
  placeOrder(input: {
    slug: string;
    payload: OrderPayload;
    clientKey: string;
  }): Promise<PlacedOrder>;
  getOrder(input: { slug: string; token: string }): Promise<OrderReceipt>;
  listMyOrders(input: { slug: string; tokens: readonly string[] }): Promise<OrderRow[]>;
  createProofUploadUrl(input: { slug: string; token: string }): Promise<ProofUpload>;
  submitProof(input: {
    slug: string;
    token: string;
    method: PaymentMethod;
    referenceNo: string;
    path: string;
  }): Promise<Payment>;
  rateOrder(input: {
    slug: string;
    token: string;
    stars: number;
    comment: string | null;
  }): Promise<OrderRating>;
  subscribePush(input: {
    slug: string;
    token: string;
    subscription: unknown;
  }): Promise<{ ok: true }>;
  // Notify me off: this phone (its push address) stops getting the order's steps.
  unsubscribePush(input: { slug: string; token: string; endpoint: string }): Promise<{ ok: true }>;
  // The platform's push key (launch phase 5, Q5); null where pushes are only recorded (sample data, a laptop).
  getPushKey(): Promise<{ key: string | null }>;
  // T145: whether this phone gets the order's steps, read from the server (Notify me on the receipt).
  checkOrderPush(input: { slug: string; token: string }): Promise<{ on: boolean }>;
  // T145: a phone that already has notifications on follows a new order without a tap (after Place order).
  linkPhoneToOrder(input: { slug: string; token: string }): Promise<{ on: boolean }>;
  // T145 Account › Notifications: this phone gets the shop's pushes; on keeps it (and marks it as the
  // signed-in member's), off drops it with its order links and news yes.
  getPhonePush(input: { slug: string }): Promise<{ on: boolean }>;
  turnOnPhonePush(input: { slug: string }): Promise<{ on: boolean }>;
  turnOffPhonePush(input: { slug: string }): Promise<{ on: boolean }>;
  resolveMapsLink(input: { url: string }): Promise<LatLng>;
  joinAsMember(input: {
    slug: string;
    name: string;
    phone: string;
    orderToken?: string | undefined;
    // The face picked on the join form (T95); left out when skipped.
    avatar?: OwnerAvatar | undefined;
  }): Promise<MemberAccount>;
  getMyAccount(input: { slug: string }): Promise<MemberAccount | null>;
  // The welcome stamp (T141): the screen asks the phone from the tap first (T258), then the server proves it with
  // a push before the stamp lands. `push_blocked` when the customer says no. `news` is the Shop news tick:
  // it is kept for the phone, and the stamp needs it (`welcome_needs_news`, T145).
  claimWelcomeStamp(input: { slug: string; news: boolean }): Promise<MemberAccount>;
  // The member's picture (T95): a face, a customised face, initials or a photo; null goes back to the
  // first letter of their name.
  saveMyAvatar(input: { slug: string; avatar: OwnerAvatar | null }): Promise<MemberAccount>;
  saveAddress(input: { slug: string; address: CustomerAddress }): Promise<CustomerAddress[]>;
  removeAddress(input: { slug: string; id: string }): Promise<CustomerAddress[]>;
  claimReward(input: { slug: string }): Promise<RewardClaim>;
  getSchedule(input: {
    slug: string;
    type: OrderType;
    lines: readonly { itemId: string; qty: number }[];
  }): Promise<Schedule>;
  // Push News (T106): this phone's news yes or no (kept per subscription; order updates stay on), and the
  // shop's sent news of the last 30 days for Account › News from the shop.
  getNewsChoice(input: { slug: string }): Promise<{ news: boolean }>;
  setNewsChoice(input: { slug: string; news: boolean }): Promise<{ news: boolean }>;
  listShopNews(input: { slug: string }): Promise<ShopNewsItem[]>;
  // A news push was tapped: its delivery id rides in the link (`d`), so the owner's results count it.
  markNewsOpened(input: { slug: string; deliveryId: string }): Promise<{ ok: true }>;
}

export interface CustomerAuthAdapter {
  sendCustomerCode(input: { email: string }): Promise<SendCodeResult>;
  verifyCustomerCode(input: { email: string; code: string }): Promise<{ email: string }>;
  signOutCustomer(): Promise<void>;
  // T216: a PIN opens one card at one shop. A starter PIN answers `setup`, and setUpPin finishes it.
  loginWithPin(input: PinLoginInput & { slug: string }): Promise<PinLoginResult>;
  setUpPin(input: PinSetupInput & { slug: string }): Promise<MemberAccount>;
  // T217, Account › Edit details: what a new mobile or PIN asks for, then each change.
  getMyLogin(input: { slug: string }): Promise<MyLogin>;
  saveMyDetails(input: MyDetailsInput & { slug: string }): Promise<MemberAccount>;
  saveMyEmail(input: MyEmailInput & { slug: string }): Promise<MemberAccount>;
  saveMyPin(input: MyPinInput & { slug: string }): Promise<{ ok: true }>;
}

export interface OwnerOrdersAdapter {
  listOrders(
    input:
      | { slug: string; open: true; q?: string | undefined }
      // Orders made from one business day to another, both included (T95: at most 92 days).
      | { slug: string; from: string; to: string; q?: string | undefined }
      // A search on any day (T126): name, phone, order number or pickup code, newest first.
      | { slug: string; anyDay: true; q: string },
  ): Promise<BoardOrder[]>;
  // The Calendar (T95): every order due in the range, walk-in, order now and booked; cancelled and
  // expired left out.
  listScheduled(input: {
    slug: string;
    from: string;
    to: string;
  }): Promise<{ orders: BoardOrder[]; days: DayLoad[] }>;
  findOrder(input: { slug: string; code: string }): Promise<BoardOrder[]>;
  markSeen(input: { slug: string; orderId: string }): Promise<BoardOrder>;
  getOrderDetail(input: { slug: string; orderId: string }): Promise<OwnerOrder>;
  getProofUrl(input: { slug: string; path: string }): Promise<string>;
  // The Chats list (T87): open orders' chats and today's finished ones, waiting first.
  listChats(input: { slug: string }): Promise<ChatSummary[]>;
  // The owner opened an order's chat: the customer's lines count as seen.
  markChatSeen(input: { slug: string; orderId: string }): Promise<ChatSummary>;
  reviewPayment(input: {
    slug: string;
    orderId: string;
    approve: boolean;
    rejectReason?: string | undefined;
  }): Promise<Payment>;
  // `amount` (T111): what the customer paid now, for a part payment or the rest; left out = all of it.
  recordPayment(
    input: {
      slug: string;
      orderId: string;
      method: PaymentMethod;
      amount?: number | undefined;
    } & RequestKeyed,
  ): Promise<Payment>;
  // New order and Edit order (T111). The quote prices the lines and checks them the server's way;
  // `orderId` quotes an edit (its own lines, time and items count as free).
  quoteOwnerOrder(input: {
    slug: string;
    payload: OwnerOrderPayload;
    orderId?: string | undefined;
  }): Promise<OwnerQuote>;
  createOwnerOrder(input: {
    slug: string;
    input: CreateOwnerOrderInput;
  }): Promise<OwnerOrderCreated>;
  editOrder(input: { slug: string; orderId: string; input: EditOrderInput }): Promise<OwnerOrder>;
  // Puts a discount on an open order, or takes it off with null (T231). Pro; taking off works on every plan.
  setDiscount(input: {
    slug: string;
    orderId: string;
    input: SetDiscountInput;
  }): Promise<OwnerOrder>;
  // The days and times New order and Edit order can pick (the owner's 60 days, like Change time).
  getOwnerSchedule(input: {
    slug: string;
    lines: OwnerOrderPayload['lines'];
    orderId?: string | undefined;
  }): Promise<Schedule>;
  // The money was given back after an edit made the order smaller (T111).
  recordGiveBack(input: { slug: string; orderId: string } & RequestKeyed): Promise<Payment>;
  advanceOrder(input: {
    slug: string;
    orderId: string;
    toStatus: OrderStatus;
    trackingUrl?: string | undefined;
  }): Promise<OwnerOrder>;
  recallOrder(input: { slug: string; orderId: string }): Promise<OwnerOrder>;
  rescheduleOrder(input: {
    slug: string;
    orderId: string;
    scheduledAt: string;
    override?: boolean | undefined;
  }): Promise<OwnerOrder>;
  // The days and times this order can move to (T85): its own spot and items count as free.
  getRescheduleSchedule(input: { slug: string; orderId: string }): Promise<Schedule>;
  saveOwnerNote(input: { slug: string; orderId: string; note: string | null }): Promise<OwnerOrder>;
  // `itemsGone` (T235): what was made is used up, so it does not go back in the stock count.
  cancelOrder(input: {
    slug: string;
    orderId: string;
    reason: string;
    itemsGone?: boolean | undefined;
  }): Promise<OwnerOrder>;
  saveDeliveryInfo(input: {
    slug: string;
    orderId: string;
    provider?: string | undefined;
    trackingUrl?: string | undefined;
    riderName?: string | undefined;
    riderPhone?: string | undefined;
  }): Promise<OwnerOrder>;
  getBookingRules(input: { slug: string }): Promise<BookingRules>;
  saveBookingRules(input: { slug: string; rules: BookingRules }): Promise<BookingRules>;
  setPause(input: { slug: string; mode: PauseMode }): Promise<OpenState>;
}

// Offline New order (api.md "Offline New order", T177 and T178): the shop's phones, the signed menu copy and
// one offline sale per call. Only a phone turned on in Settings › Devices uses it.
export interface OwnerOfflineAdapter {
  listOfflineDevices(input: { slug: string }): Promise<OfflineDevices>;
  armOfflineDevice(input: { slug: string; device: ArmDeviceInput }): Promise<ArmedDevice>;
  revokeOfflineDevice(input: { slug: string; id: string }): Promise<{ revokedAt: string | null }>;
  getOfflinePack(input: { slug: string; deviceId: string }): Promise<OfflinePack>;
  sendOfflineSale(input: { slug: string; sale: OfflineSaleUpload }): Promise<OfflineUploadAnswer>;
  offlineHeartbeat(input: { slug: string; beat: OfflineHeartbeatInput }): Promise<void>;
}

export interface OwnerSamplesAdapter {
  applySamplePack(input: { slug: string; packSlug: string }): Promise<PublicShop>;
  clearSamples(input: { slug: string }): Promise<PublicShop>;
}

// Set up with AI (T254): reads photos, PDFs and text into a draft. Help mode only; it saves nothing.
export interface OwnerAiSetupAdapter {
  readSetup(input: ReadSetupInput): Promise<AiReading>;
}

export interface OwnerCatalogAdapter {
  listCategories(): Promise<Category[]>;
  saveCategory(input: CategoryDraft): Promise<Category>;
  removeCategory(input: { id: string }): Promise<void>;
  listItems(): Promise<OwnerItem[]>;
  saveItem(input: { id?: string; draft: ItemDraft }): Promise<OwnerItem>;
  removeItem(input: { id: string }): Promise<void>;
  setItemStatus(input: { id: string; status: ItemStatus }): Promise<OwnerItem>;
  setSoldOut(input: {
    variantId: string;
    availability: Availability;
    soldOutUntil?: string | null;
  }): Promise<OwnerItem>;
  listOptionGroups(): Promise<OwnerOptionGroup[]>;
  saveOptionGroup(input: OptionGroupDraft): Promise<OwnerOptionGroup>;
  removeOptionGroup(input: { id: string }): Promise<void>;
  listVariantTemplates(): Promise<OwnerVariantTemplate[]>;
  saveVariantTemplate(input: SaveVariantTemplateInput): Promise<SaveVariantTemplateResult>;
  removeVariantTemplate(input: { id: string }): Promise<RemoveVariantTemplateResult>;
  // Recently deleted (T245): add-ons and variants, kept for 30 days.
  listDeletedSets(): Promise<DeletedSet[]>;
  putBackSet(input: { id: string }): Promise<PutBackResult>;
  saveSortOrder(input: SortOrderInput): Promise<void>;
  // Bulk menu actions (Q7, T117): one call, all or nothing.
  bulkItems(input: BulkItemsInput): Promise<BulkItemsResult>;
}

// The owner's uploads (T65, T66, T116): every owner picture goes through these two steps, whatever area it
// is for (menu, look, payment QR, own photo, plan receipt), so the area can move to the API on its own.
export interface UploadsAdapter {
  // bytes: the size after shrinking, checked against the shop's storage (T66); never asked for proofs.
  createUploadUrl(input: { kind: UploadKind; bytes?: number | undefined }): Promise<UploadResult>;
  // After the phone sent the file: the real size and type are checked and the file counts (X7).
  confirmUpload(input: { id: string }): Promise<ConfirmUploadResult>;
}

// The shop comes from the owner's login (T34), so no method takes a slug.
export interface OwnerMembersAdapter {
  getStampCard(): Promise<StampCardSettings>;
  previewStampCardChange(input: StampCardSettings): Promise<StampCardImpact>;
  saveStampCard(input: StampCardSettings): Promise<StampCardSettings>;
  // Gives points instead of stamps, or changes them (T240, Pro).
  savePoints(input: PointsDraft): Promise<StampCardSettings>;
  backToStamps(): Promise<StampCardSettings>;
  setStampCardStatus(input: { status: StampCardStatus }): Promise<StampCardSettings>;
  getMembersOverview(): Promise<MembersOverview>;
  listCustomers(input: ListCustomersInput): Promise<CustomerPage>;
  getMember(input: { customerId: string }): Promise<MemberDetail>;
  findMember(input: { code: string }): Promise<FoundMember>;
  giveStamp(input: {
    customerId: string;
    clientKey: string;
    confirmRecent: boolean;
  }): Promise<CounterChange>;
  undoChange(input: { customerId: string; entryId: string }): Promise<MemberDetail>;
  adjustStamps(input: AdjustStampsInput): Promise<MemberDetail>;
  // `prizeId`: which prize, in a shop that gives points.
  useReward(input: {
    customerId: string;
    clientKey: string;
    prizeId?: string | null;
  }): Promise<CounterChange>;
  saveMemberNote(input: { customerId: string; note: string | null }): Promise<MemberDetail>;
  removeMember(input: { customerId: string }): Promise<{ ok: true }>;
  // T216: a member the shop adds, with the starter PIN to hand over. It shows only in this answer.
  addMember(input: AddMemberInput): Promise<StarterPin>;
  /** A whole list (T218): who already has a card, then one small batch at a time. */
  checkMemberList(input: CheckMemberListInput): Promise<MemberListCheck>;
  addMemberList(input: AddMemberListInput): Promise<AddMemberListResult>;
  editMember(input: EditMemberInput & { customerId: string }): Promise<MemberDetail>;
  newStarterPin(input: { customerId: string }): Promise<StarterPin>;
  getPinSettings(): Promise<PinSettings>;
  savePinSettings(input: PinSettings): Promise<PinSettings>;
  listRewardClaims(): Promise<OwnerClaim[]>;
  giveClaim(input: { claimId: string }): Promise<OwnerClaim>;
  cancelClaim(input: { claimId: string; reason: ClaimCancelReason }): Promise<OwnerClaim>;
}

// Push News (T106): Members › News. The shop comes from the owner's login (T34).
export interface OwnerNewsAdapter {
  getNewsOverview(): Promise<NewsOverview>;
  getNews(input: { newsId: string }): Promise<OwnerNews>;
  saveNews(input: SaveNewsInput): Promise<OwnerNews>;
  cancelNews(input: { newsId: string }): Promise<OwnerNews>;
  deleteNews(input: { newsId: string }): Promise<{ ok: true }>;
  sendNewsTest(input: NewsTestInput): Promise<{ ok: true }>;
  savePushSettings(input: PushSettings): Promise<PushSettings>;
}

// Owner Settings (decisions T64 to T68): one read for the shop's settings, one save per section, the
// owner's profile and emails, the plan, storage, cleanups and exports. No method takes a slug (T34).
export interface OwnerSettingsAdapter {
  getSettings(): Promise<OwnerSettings>;
  saveShopFacts(input: ShopFacts): Promise<OwnerSettings>;
  saveHours(input: HoursSettings): Promise<OwnerSettings>;
  saveOrdering(input: OrderingSettings): Promise<OwnerSettings>;
  saveDelivery(input: DeliverySettings): Promise<OwnerSettings>;
  savePayments(input: PaymentSettings): Promise<OwnerSettings>;
  // The shop's printed receipt (T234), part of Pro: who sells reads it, only the owner changes it.
  getReceipt(): Promise<ReceiptSettings>;
  saveReceipt(input: SaveReceiptInput): Promise<ReceiptSettings>;
  getProfile(): Promise<OwnerProfile>;
  saveProfile(input: SaveProfileInput): Promise<OwnerProfile>;
  sendPasswordCode(): Promise<SendCodeResult>;
  resetPasswordWithCode(input: { code: string; newPassword: string }): Promise<{ ok: true }>;
  /** The first password, from the setup checklist (T249): no code, and only while there is none. */
  setFirstPassword(input: FirstPasswordInput): Promise<{ ok: true }>;
  signOutEverywhere(): Promise<{ ok: true }>;
  requestAccountDelete(): Promise<{ ok: true }>;
  getNotificationPrefs(): Promise<NotificationPrefs>;
  saveNotificationPrefs(input: NotificationPrefs): Promise<NotificationPrefs>;
  // New-order alerts on this phone or laptop (launch phase 5, Q2). The key is null where pushes are only
  // recorded (sample data, a laptop); a device is named by its push address.
  getOwnerPushKey(): Promise<{ key: string | null }>;
  getDeviceAlerts(input: { endpoint: string }): Promise<{ on: boolean }>;
  turnOnDeviceAlerts(input: { subscription: unknown }): Promise<{ on: boolean }>;
  turnOffDeviceAlerts(input: { endpoint: string }): Promise<{ on: boolean }>;
  // Send a test alert to this device (T153).
  testDeviceAlert(input: { endpoint: string }): Promise<{ sent: boolean }>;
  getPlan(): Promise<Plan>;
  submitPlanPayment(input: SubmitPlanPaymentInput): Promise<Plan>;
  // Back to Starter after the paid days, or keep Pro (T225).
  setPlanNext(input: SetPlanNextInput): Promise<Plan>;
  // The Billing chat (T88): a short note to Smart App PH.
  sendPlanNote(input: SendBillingNoteInput): Promise<Plan>;
  // A photo (payment proof or reference) with an optional reference number (T107).
  sendPlanPhoto(input: SendBillingPhotoInput): Promise<Plan>;
  // The owner opened the chat: our lines count as seen (T107).
  markPlanChatSeen(): Promise<Plan>;
  getStorage(): Promise<StorageSummary>;
  previewCleanup(input: { kind: CleanupKind }): Promise<CleanupPreview>;
  runCleanup(input: { kind: CleanupKind; token: string }): Promise<StorageSummary>;
  // The photo library (T93, T202): every photo, links to the payment photos on screen, and deleting or
  // zipping the ticked ones.
  listStoredFiles(): Promise<StoredFileList>;
  listFilePictures(input: FilePicturesInput): Promise<FilePictures>;
  deleteStoredFiles(input: StoredFileIdsInput): Promise<StorageSummary>;
  downloadStoredFiles(input: StoredFileIdsInput): Promise<FilesDownload>;
  createExport(input: CreateExportInput): Promise<DataExport>;
  getExport(input: { id: string }): Promise<DataExport>;
}

// Owner Home (decisions T69 to T71): today's numbers and the 7 or 30 day trend. The live board comes from
// listOrders, so Home and Orders always show the same orders.
export interface OwnerHomeAdapter {
  getHome(): Promise<HomeSummary>;
  // Kept for Insights (MVP B): Home itself no longer compares periods (T83).
  getHomeTrends(input: { range: HomeRange }): Promise<HomeTrends>;
  // One period's plain facts for the Home period picker (T83); dates are Manila days.
  getHomePeriod(input: { from: string; to: string }): Promise<HomePeriodData>;
}

// Team (T226): who did what in the shop. Pro only: a Starter shop gets `plan_needed`. People, their logins and the
// shop's devices (T227) are for the owner's email login alone.
export interface OwnerTeamAdapter {
  getTeam(): Promise<Team>;
  // The first PIN is in the answer once, to hand over; it is never sent again.
  addPerson(input: PersonInput): Promise<FirstPin>;
  changePerson(input: PersonInput & { id: string }): Promise<TeamPerson>;
  // A new first PIN: the old one stops and they are logged out everywhere.
  newPin(input: { id: string }): Promise<FirstPin>;
  turnOffPerson(input: { id: string }): Promise<TeamPerson>;
  turnOnPerson(input: { id: string }): Promise<FirstPin>;
  setMyPin(input: PinInput): Promise<Ok>;
  setCashierLimit(input: CashierLimitInput): Promise<Ok>;
  // This browser is the team's from now on; the owner is logged out on it.
  useThisDevice(input: UseHereInput): Promise<StaffDoor>;
  linkDevice(input: DeviceLinkInput): Promise<DeviceLink>;
  // The link that was just made, to the person's own email; the address is never kept (T244).
  emailLink(input: EmailLinkInput & { id: string }): Promise<LinkEmailed>;
  unlinkDevice(input: { id: string }): Promise<Ok>;
  // Newest first; `cursor` is the last answer's `next`, for older lines.
  // `who`: only one person's lines, by actorKey (T227).
  listActivity(input: {
    group: ActivityGroup;
    who?: ActivityWho | undefined;
    cursor: string | null;
  }): Promise<ActivityPage>;
  getActivityToday(): Promise<ActivityToday>;
}

// A yes for big money, and money back for items of a finished order (T230).
export interface OwnerAsksAdapter {
  // For the owner and the managers: what waits for an answer, then money promised for later.
  listAsks(): Promise<Ask[]>;
  // What this person may still give back alone today.
  getLimit(): Promise<GiveBackLimitNow>;
  // Who can say yes, and whose PIN can be typed on this device.
  listHelpers(): Promise<AskHelper[]>;
  getAsk(input: { id: string }): Promise<Ask>;
  ask(input: AskInput & RequestKeyed): Promise<Ask>;
  // The first answer counts; whoever is second gets the question as it stands.
  answer(input: AnswerAskInput & { id: string }): Promise<Ask>;
  // The owner's or a manager's PIN, typed on the device of the person who asks.
  pinYes(input: PinYesInput & { id: string }): Promise<Ask>;
  stop(input: { id: string }): Promise<Ask>;
  // Nobody could answer: the customer leaves their number.
  later(input: GiveLaterInput & { id: string }): Promise<Ask>;
  // The money goes now, with the yes. Answers the order as it is after it.
  use(input: { id: string } & RequestKeyed): Promise<OwnerOrder>;
  // "I sent it": promised money.
  sent(input: MoneySentInput & { id: string } & RequestKeyed): Promise<Ask>;
  // Money back for items, without a yes: `over_limit` when a cashier has to ask.
  returnItems(input: ReturnItemsInput & { orderId: string } & RequestKeyed): Promise<OwnerOrder>;
}

// Stock counts (T235), part of Pro. Every answer is the whole book as it is now.
export interface OwnerStockAdapter {
  getStock(): Promise<StockBook>;
  // `count_changed`: one was sold since the person looked, and nothing is saved.
  countStock(input: CountStockInput & RequestKeyed): Promise<StockBook>;
  addStock(input: AddStockInput & RequestKeyed): Promise<StockBook>;
  stopStock(input: StopStockInput): Promise<StockBook>;
}

// Vouchers (T241), part of Pro. Every change answers with the whole page.
export interface OwnerVouchersAdapter {
  listVouchers(): Promise<OwnerVouchers>;
  // The ones that are on, for the counter; no sums of money.
  listReady(): Promise<MemberVoucher[]>;
  createVoucher(input: { input: VoucherInput }): Promise<OwnerVouchers>;
  // `voucher_locked`: somebody used it, so only its last day and how many in all can change.
  changeVoucher(input: { id: string; input: VoucherInput }): Promise<OwnerVouchers>;
  turnVoucher(input: { id: string; on: boolean }): Promise<OwnerVouchers>;
  removeVoucher(input: { id: string }): Promise<OwnerVouchers>;
}

// The cash drawer (T232), part of Pro. What should be inside never reaches whoever counts it.
export interface OwnerDrawersAdapter {
  getMyDrawer(): Promise<MyDrawer>;
  // The count at the start; `drawer_open` when somebody was faster.
  openDrawer(input: OpenDrawerInput & RequestKeyed): Promise<MyDrawer>;
  // `again` closes nothing: count once more. `takeOver` opens the next one with the same cash.
  countDrawer(input: CountDrawerInput & { id: string } & RequestKeyed): Promise<CountedDrawer>;
  // Cash out or in; `over_limit` when a cashier has to ask.
  moveCash(input: DrawerMoveInput & { id: string } & RequestKeyed): Promise<MyDrawer>;
  // For the owner and the managers.
  listDrawers(input: { cursor: string | null }): Promise<DrawersPage>;
  getDrawer(input: { id: string }): Promise<DrawerDetail>;
  // "I talked to them."
  lookAtDrawer(input: { id: string }): Promise<DrawerDetail>;
  // Closed without counting: somebody forgot it.
  skipDrawer(input: { id: string }): Promise<DrawerDetail>;
}

// The Sales page (T233), part of Pro. Costs, the goal and the Excel file are the owner's alone.
export interface OwnerSalesAdapter {
  getSales(input: { from: string; to: string }): Promise<SalesData>;
  getSalesWeek(): Promise<SalesWeek>;
  // Null goes back to the goal we suggest.
  saveGoal(input: SaveGoalInput): Promise<SalesWeek>;
  // Every item that is not archived, in the menu's order.
  getCosts(): Promise<ItemCost[]>;
  // Only the sizes that changed; all of them or none.
  saveCosts(input: SaveCostsInput): Promise<ItemCost[]>;
  makeSalesFile(input: SalesExportInput): Promise<SalesExport>;
}

// The kitchen and packing screen (T228), part of Pro. Every change answers the whole board as it is after it.
export interface OwnerBoardAdapter {
  getBoard(): Promise<KitchenBoard>;
  setMade(input: LineMadeInput & { lineId: string }): Promise<KitchenBoard>;
  // Ready on an order that is Ready already ticks what was added to it since.
  step(input: BoardStepInput & { orderId: string }): Promise<KitchenBoard>;
  undo(input: { orderId: string }): Promise<KitchenBoard>;
  listItems(): Promise<BoardItem[]>;
  setSoldOut(input: BoardSoldOutInput & { itemId: string }): Promise<BoardItem>;
}

// Owner Editor (decisions T72 to T75): one draft per shop, saved with the version it started from.
export interface OwnerEditorAdapter {
  getStorefrontDraft(): Promise<StorefrontDraftState>;
  saveStorefrontDraft(input: SaveStorefrontDraftInput): Promise<StorefrontDraftState>;
  publishStorefront(input: PublishStorefrontInput): Promise<ContentVersion>;
  discardStorefrontDraft(): Promise<ContentVersion>;
  createPreviewToken(): Promise<PreviewToken>;
}

// Sign-up and going live (T89, T90): the public sign-up steps, the browser events the server sends on to
// Meta, and the owner's go-live checklist. registerShop needs the new owner's login.
export interface OnboardingAdapter {
  // T261: the free trial days from Super Admin › Setup, for the sign-up, Log in and Go live words.
  getPlanOffer(): Promise<PlanOffer>;
  saveSignupLead(input: SignupLeadInput): Promise<SignupLeadResult>;
  registerShop(input: RegisterShopInput): Promise<OwnerOnboarding>;
  // The signed-in owner's shop, or null when sign-up stopped before the shop step (T116).
  getMyShop(): Promise<MyShop | null>;
  trackEvent(input: TrackInput): Promise<{ ok: true }>;
  getOnboarding(): Promise<OwnerOnboarding>;
  askToGoLive(): Promise<OwnerOnboarding>;
  // T263: the shop's link, the ones it had before, and when it may change again.
  getShopLink(): Promise<ShopLink>;
  // Nobody has this link, now or before.
  isSlugFree(input: { slug: string }): Promise<boolean>;
  changeShopLink(input: ChangeShopLinkInput): Promise<ShopLink>;
}

// A write that may be tapped twice or that the network may send again: the same key runs it once (T134, S6).
// The API adapter sends it as the Idempotency-Key header, never in the body.
export interface RequestKeyed {
  requestKey?: string;
}

// Super Admin (decisions T88 to T92): the platform admin only; anyone else gets Not found (rule 12).
export interface PlatformAdapter {
  getAdminToday(): Promise<AdminToday>;
  listAdminShops(input: ListAdminShopsInput): Promise<AdminShopList>;
  getAdminShop(input: ShopIdInput): Promise<AdminShopDetail>;
  // Messages (T253): every shop's Billing chat, newest first.
  getAdminInbox(): Promise<AdminInbox>;
  // The chat is on screen: the owner's lines count as read. Opening a shop alone never does this.
  markBillingSeen(input: ShopIdInput): Promise<{ ok: true }>;
  listLeads(): Promise<AdminLead[]>;
  markLeadContacted(input: LeadIdInput): Promise<AdminLead>;
  approveGoLive(input: ShopIdInput & RequestKeyed): Promise<AdminShopDetail>;
  // "Not yet": back to setting up with what to fix (T134).
  notYetGoLive(input: NotYetInput & RequestKeyed): Promise<AdminShopDetail>;
  reviewPlanPayment(input: ReviewPlanPaymentInput & RequestKeyed): Promise<AdminShopDetail>;
  // Takes an approved payment back at any time; its days come off (T134).
  voidPlanPayment(input: VoidPlanPaymentInput & RequestKeyed): Promise<AdminShopDetail>;
  // Takes the newest approval back within its 10 minutes; its Meta events never go (T118 Q4).
  undoPlanApproval(input: UndoApprovalInput): Promise<AdminShopDetail>;
  // Marks a shop as a test: no Meta events, left out of Today's money (T118 Q7).
  setTestShop(input: SetTestShopInput): Promise<AdminShopDetail>;
  // Offline New order for a test or sample shop (T177); off turns every phone of the shop off.
  setOfflineSales(input: SetOfflineSalesInput): Promise<AdminShopDetail>;
  // Changes a shop's link with no wait (T263); the old one keeps opening the shop.
  setShopLink(input: SetShopLinkInput): Promise<AdminShopDetail>;
  // Moves a shop to Pro or back to Starter now, with no payment (T225): a pilot shop, or a fix.
  setShopPlan(input: SetShopPlanInput): Promise<AdminShopDetail>;
  // Billing Test tools on a test shop (T140): staging and sample data only.
  testPlan(input: TestPlanInput): Promise<AdminShopDetail>;
  recordPlanPayment(input: RecordPlanPaymentInput & RequestKeyed): Promise<AdminShopDetail>;
  extendPlan(input: ExtendDaysInput & RequestKeyed): Promise<AdminShopDetail>;
  sendPlanReminder(input: ShopIdInput): Promise<AdminShopDetail>;
  sendOwnerCode(input: ShopIdInput): Promise<AdminShopDetail>;
  sendBillingNote(input: BillingNoteInput): Promise<AdminShopDetail>;
  closeShop(input: CloseShopInput & RequestKeyed): Promise<AdminShopDetail>;
  // Reopens a closed shop, or calls off a planned close (Cancel closing, T134).
  reopenShop(input: ShopIdInput & RequestKeyed): Promise<AdminShopDetail>;
  deleteShop(input: DeleteShopInput): Promise<{ ok: true }>;
  createClientShop(input: CreateClientInput): Promise<AdminShopDetail>;
  startSupport(input: StartSupportInput): Promise<SupportSession>;
  endSupport(): Promise<SupportEnd>;
  listAdminPayments(input: ListAdminPaymentsInput): Promise<AdminPaymentList>;
  /** Super Admin › Offline phones (T182): every phone turned on, across shops. */
  listOfflineDevices(): Promise<AdminOfflineDevices>;
  getTracking(): Promise<TrackingSummary>;
  setTracking(input: SetTrackingInput): Promise<TrackingSummary>;
  retryTrackEvents(): Promise<TrackingSummary>;
  sendTestEvent(): Promise<TrackingSummary>;
  getPlatformSetup(): Promise<PlatformSetup>;
  savePlatformSetup(input: PlatformSetup): Promise<PlatformSetup>;
  // T156: the founder's GCash or Maya QR for Setup, in the owner upload's two steps.
  createSetupQrUpload(input: SetupQrUploadInput): Promise<UploadResult>;
  confirmSetupQr(input: SetupQrConfirmInput): Promise<ConfirmUploadResult>;
}

// The sign-up tour (T108): sample shops only, in every build (no API route; docs/api.md "Sign-up tour").
export interface ShowcaseAdapter {
  getShowcase(): Promise<Showcase>;
}

export interface DataAdapters {
  storefront: StorefrontAdapter;
  customerAuth: CustomerAuthAdapter;
  ownerOrders: OwnerOrdersAdapter;
  ownerSamples: OwnerSamplesAdapter;
  ownerAiSetup: OwnerAiSetupAdapter;
  ownerOffline: OwnerOfflineAdapter;
  ownerCatalog: OwnerCatalogAdapter;
  uploads: UploadsAdapter;
  ownerMembers: OwnerMembersAdapter;
  ownerNews: OwnerNewsAdapter;
  ownerSettings: OwnerSettingsAdapter;
  ownerHome: OwnerHomeAdapter;
  ownerTeam: OwnerTeamAdapter;
  ownerAsks: OwnerAsksAdapter;
  ownerDrawers: OwnerDrawersAdapter;
  ownerVouchers: OwnerVouchersAdapter;
  ownerStock: OwnerStockAdapter;
  ownerSales: OwnerSalesAdapter;
  ownerBoard: OwnerBoardAdapter;
  ownerEditor: OwnerEditorAdapter;
  onboarding: OnboardingAdapter;
  platform: PlatformAdapter;
  showcase: ShowcaseAdapter;
}

/** What a shop page needs: the storefront and the customer's sign-in. */
export type ShopAdapters = Pick<DataAdapters, 'storefront' | 'customerAuth'>;
