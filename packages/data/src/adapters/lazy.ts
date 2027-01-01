// Adapters that load their implementation on the first call. Every adapter method is async already,
// so screens can't tell; the code (and the mock's shop packs) leaves first-load JS.
import type {
  CustomerAuthAdapter,
  DataAdapters,
  OwnerAiSetupAdapter,
  OwnerCatalogAdapter,
  OwnerEditorAdapter,
  OwnerHomeAdapter,
  OwnerMembersAdapter,
  OwnerNewsAdapter,
  OwnerOrdersAdapter,
  OwnerOfflineAdapter,
  OwnerSamplesAdapter,
  OnboardingAdapter,
  OwnerSettingsAdapter,
  OwnerBoardAdapter,
  OwnerAsksAdapter,
  OwnerDrawersAdapter,
  OwnerVouchersAdapter,
  OwnerStockAdapter,
  OwnerSalesAdapter,
  OwnerTeamAdapter,
  PlatformAdapter,
  ShopAdapters,
  ShowcaseAdapter,
  StorefrontAdapter,
  UploadsAdapter,
} from './types';

// The sample-data store loads only when a screen first asks for data.
export const loadMockStore = () => import('../mocks/browser').then((m) => m.getMockStore());

/**
 * The storefront's two areas only, so a shop page carries none of the owner wrappers (the JS budget). The
 * dashboard's set below reuses them.
 */
export function lazyShopAdapters(load: () => Promise<ShopAdapters>): ShopAdapters {
  let loading: Promise<ShopAdapters> | null = null;
  const real = () => (loading ??= load());

  const storefront: StorefrontAdapter = {
    getStorefront: async (input) => (await real()).storefront.getStorefront(input),
    getStorefrontPreview: async (input) => (await real()).storefront.getStorefrontPreview(input),
    quoteOrder: async (input) => (await real()).storefront.quoteOrder(input),
    placeOrder: async (input) => (await real()).storefront.placeOrder(input),
    getMyVouchers: async (input) => (await real()).storefront.getMyVouchers(input),
    getOrder: async (input) => (await real()).storefront.getOrder(input),
    listMyOrders: async (input) => (await real()).storefront.listMyOrders(input),
    createProofUploadUrl: async (input) => (await real()).storefront.createProofUploadUrl(input),
    submitProof: async (input) => (await real()).storefront.submitProof(input),
    rateOrder: async (input) => (await real()).storefront.rateOrder(input),
    subscribePush: async (input) => (await real()).storefront.subscribePush(input),
    unsubscribePush: async (input) => (await real()).storefront.unsubscribePush(input),
    getPushKey: async () => (await real()).storefront.getPushKey(),
    checkOrderPush: async (input) => (await real()).storefront.checkOrderPush(input),
    linkPhoneToOrder: async (input) => (await real()).storefront.linkPhoneToOrder(input),
    getPhonePush: async (input) => (await real()).storefront.getPhonePush(input),
    turnOnPhonePush: async (input) => (await real()).storefront.turnOnPhonePush(input),
    turnOffPhonePush: async (input) => (await real()).storefront.turnOffPhonePush(input),
    resolveMapsLink: async (input) => (await real()).storefront.resolveMapsLink(input),
    joinAsMember: async (input) => (await real()).storefront.joinAsMember(input),
    getMyAccount: async (input) => (await real()).storefront.getMyAccount(input),
    claimWelcomeStamp: async (input) => (await real()).storefront.claimWelcomeStamp(input),
    saveMyAvatar: async (input) => (await real()).storefront.saveMyAvatar(input),
    saveAddress: async (input) => (await real()).storefront.saveAddress(input),
    removeAddress: async (input) => (await real()).storefront.removeAddress(input),
    claimReward: async (input) => (await real()).storefront.claimReward(input),
    getSchedule: async (input) => (await real()).storefront.getSchedule(input),
    getNewsChoice: async (input) => (await real()).storefront.getNewsChoice(input),
    setNewsChoice: async (input) => (await real()).storefront.setNewsChoice(input),
    listShopNews: async (input) => (await real()).storefront.listShopNews(input),
    markNewsOpened: async (input) => (await real()).storefront.markNewsOpened(input),
  };

  const customerAuth: CustomerAuthAdapter = {
    sendCustomerCode: async (input) => (await real()).customerAuth.sendCustomerCode(input),
    verifyCustomerCode: async (input) => (await real()).customerAuth.verifyCustomerCode(input),
    loginWithPin: async (input) => (await real()).customerAuth.loginWithPin(input),
    setUpPin: async (input) => (await real()).customerAuth.setUpPin(input),
    getMyLogin: async (input) => (await real()).customerAuth.getMyLogin(input),
    saveMyDetails: async (input) => (await real()).customerAuth.saveMyDetails(input),
    saveMyEmail: async (input) => (await real()).customerAuth.saveMyEmail(input),
    saveMyPin: async (input) => (await real()).customerAuth.saveMyPin(input),
    signOutCustomer: async () => (await real()).customerAuth.signOutCustomer(),
  };

  return { storefront, customerAuth };
}

export function lazyAdapters(load: () => Promise<DataAdapters>): DataAdapters {
  let loading: Promise<DataAdapters> | null = null;
  const real = () => (loading ??= load());
  const { storefront, customerAuth } = lazyShopAdapters(real);

  const ownerOrders: OwnerOrdersAdapter = {
    listOrders: async (input) => (await real()).ownerOrders.listOrders(input),
    listScheduled: async (input) => (await real()).ownerOrders.listScheduled(input),
    findOrder: async (input) => (await real()).ownerOrders.findOrder(input),
    markSeen: async (input) => (await real()).ownerOrders.markSeen(input),
    getOrderDetail: async (input) => (await real()).ownerOrders.getOrderDetail(input),
    getProofUrl: async (input) => (await real()).ownerOrders.getProofUrl(input),
    listChats: async (input) => (await real()).ownerOrders.listChats(input),
    markChatSeen: async (input) => (await real()).ownerOrders.markChatSeen(input),
    reviewPayment: async (input) => (await real()).ownerOrders.reviewPayment(input),
    recordPayment: async (input) => (await real()).ownerOrders.recordPayment(input),
    quoteOwnerOrder: async (input) => (await real()).ownerOrders.quoteOwnerOrder(input),
    createOwnerOrder: async (input) => (await real()).ownerOrders.createOwnerOrder(input),
    editOrder: async (input) => (await real()).ownerOrders.editOrder(input),
    setDiscount: async (input) => (await real()).ownerOrders.setDiscount(input),
    getOwnerSchedule: async (input) => (await real()).ownerOrders.getOwnerSchedule(input),
    recordGiveBack: async (input) => (await real()).ownerOrders.recordGiveBack(input),
    advanceOrder: async (input) => (await real()).ownerOrders.advanceOrder(input),
    recallOrder: async (input) => (await real()).ownerOrders.recallOrder(input),
    rescheduleOrder: async (input) => (await real()).ownerOrders.rescheduleOrder(input),
    getRescheduleSchedule: async (input) => (await real()).ownerOrders.getRescheduleSchedule(input),
    saveOwnerNote: async (input) => (await real()).ownerOrders.saveOwnerNote(input),
    cancelOrder: async (input) => (await real()).ownerOrders.cancelOrder(input),
    saveDeliveryInfo: async (input) => (await real()).ownerOrders.saveDeliveryInfo(input),
    getBookingRules: async (input) => (await real()).ownerOrders.getBookingRules(input),
    saveBookingRules: async (input) => (await real()).ownerOrders.saveBookingRules(input),
    setPause: async (input) => (await real()).ownerOrders.setPause(input),
  };

  const ownerSamples: OwnerSamplesAdapter = {
    applySamplePack: async (input) => (await real()).ownerSamples.applySamplePack(input),
    clearSamples: async (input) => (await real()).ownerSamples.clearSamples(input),
  };

  const ownerOffline: OwnerOfflineAdapter = {
    listOfflineDevices: async (input) => (await real()).ownerOffline.listOfflineDevices(input),
    armOfflineDevice: async (input) => (await real()).ownerOffline.armOfflineDevice(input),
    revokeOfflineDevice: async (input) => (await real()).ownerOffline.revokeOfflineDevice(input),
    getOfflinePack: async (input) => (await real()).ownerOffline.getOfflinePack(input),
    sendOfflineSale: async (input) => (await real()).ownerOffline.sendOfflineSale(input),
    offlineHeartbeat: async (input) => (await real()).ownerOffline.offlineHeartbeat(input),
  };

  const ownerAiSetup: OwnerAiSetupAdapter = {
    readSetup: async (input) => (await real()).ownerAiSetup.readSetup(input),
  };

  const ownerCatalog: OwnerCatalogAdapter = {
    listCategories: async () => (await real()).ownerCatalog.listCategories(),
    saveCategory: async (input) => (await real()).ownerCatalog.saveCategory(input),
    removeCategory: async (input) => (await real()).ownerCatalog.removeCategory(input),
    listItems: async () => (await real()).ownerCatalog.listItems(),
    saveItem: async (input) => (await real()).ownerCatalog.saveItem(input),
    removeItem: async (input) => (await real()).ownerCatalog.removeItem(input),
    setItemStatus: async (input) => (await real()).ownerCatalog.setItemStatus(input),
    setSoldOut: async (input) => (await real()).ownerCatalog.setSoldOut(input),
    listOptionGroups: async () => (await real()).ownerCatalog.listOptionGroups(),
    saveOptionGroup: async (input) => (await real()).ownerCatalog.saveOptionGroup(input),
    removeOptionGroup: async (input) => (await real()).ownerCatalog.removeOptionGroup(input),
    listVariantTemplates: async () => (await real()).ownerCatalog.listVariantTemplates(),
    saveVariantTemplate: async (input) => (await real()).ownerCatalog.saveVariantTemplate(input),
    removeVariantTemplate: async (input) =>
      (await real()).ownerCatalog.removeVariantTemplate(input),
    listDeletedSets: async () => (await real()).ownerCatalog.listDeletedSets(),
    putBackSet: async (input) => (await real()).ownerCatalog.putBackSet(input),
    saveSortOrder: async (input) => (await real()).ownerCatalog.saveSortOrder(input),
    bulkItems: async (input) => (await real()).ownerCatalog.bulkItems(input),
  };

  const uploads: UploadsAdapter = {
    createUploadUrl: async (input) => (await real()).uploads.createUploadUrl(input),
    confirmUpload: async (input) => (await real()).uploads.confirmUpload(input),
  };

  const ownerMembers: OwnerMembersAdapter = {
    getStampCard: async () => (await real()).ownerMembers.getStampCard(),
    previewStampCardChange: async (input) =>
      (await real()).ownerMembers.previewStampCardChange(input),
    saveStampCard: async (input) => (await real()).ownerMembers.saveStampCard(input),
    savePoints: async (input) => (await real()).ownerMembers.savePoints(input),
    backToStamps: async () => (await real()).ownerMembers.backToStamps(),
    setStampCardStatus: async (input) => (await real()).ownerMembers.setStampCardStatus(input),
    getMembersOverview: async () => (await real()).ownerMembers.getMembersOverview(),
    listCustomers: async (input) => (await real()).ownerMembers.listCustomers(input),
    getMember: async (input) => (await real()).ownerMembers.getMember(input),
    findMember: async (input) => (await real()).ownerMembers.findMember(input),
    giveStamp: async (input) => (await real()).ownerMembers.giveStamp(input),
    undoChange: async (input) => (await real()).ownerMembers.undoChange(input),
    adjustStamps: async (input) => (await real()).ownerMembers.adjustStamps(input),
    useReward: async (input) => (await real()).ownerMembers.useReward(input),
    saveMemberNote: async (input) => (await real()).ownerMembers.saveMemberNote(input),
    removeMember: async (input) => (await real()).ownerMembers.removeMember(input),
    addMember: async (input) => (await real()).ownerMembers.addMember(input),
    checkMemberList: async (input) => (await real()).ownerMembers.checkMemberList(input),
    addMemberList: async (input) => (await real()).ownerMembers.addMemberList(input),
    editMember: async (input) => (await real()).ownerMembers.editMember(input),
    newStarterPin: async (input) => (await real()).ownerMembers.newStarterPin(input),
    getPinSettings: async () => (await real()).ownerMembers.getPinSettings(),
    savePinSettings: async (input) => (await real()).ownerMembers.savePinSettings(input),
    listRewardClaims: async () => (await real()).ownerMembers.listRewardClaims(),
    giveClaim: async (input) => (await real()).ownerMembers.giveClaim(input),
    cancelClaim: async (input) => (await real()).ownerMembers.cancelClaim(input),
  };

  const ownerNews: OwnerNewsAdapter = {
    getNewsOverview: async () => (await real()).ownerNews.getNewsOverview(),
    getNews: async (input) => (await real()).ownerNews.getNews(input),
    saveNews: async (input) => (await real()).ownerNews.saveNews(input),
    cancelNews: async (input) => (await real()).ownerNews.cancelNews(input),
    deleteNews: async (input) => (await real()).ownerNews.deleteNews(input),
    sendNewsTest: async (input) => (await real()).ownerNews.sendNewsTest(input),
    savePushSettings: async (input) => (await real()).ownerNews.savePushSettings(input),
  };

  const ownerSettings: OwnerSettingsAdapter = {
    getSettings: async () => (await real()).ownerSettings.getSettings(),
    saveShopFacts: async (input) => (await real()).ownerSettings.saveShopFacts(input),
    saveHours: async (input) => (await real()).ownerSettings.saveHours(input),
    saveOrdering: async (input) => (await real()).ownerSettings.saveOrdering(input),
    saveDelivery: async (input) => (await real()).ownerSettings.saveDelivery(input),
    savePayments: async (input) => (await real()).ownerSettings.savePayments(input),
    getReceipt: async () => (await real()).ownerSettings.getReceipt(),
    saveReceipt: async (input) => (await real()).ownerSettings.saveReceipt(input),
    getProfile: async () => (await real()).ownerSettings.getProfile(),
    saveProfile: async (input) => (await real()).ownerSettings.saveProfile(input),
    sendPasswordCode: async () => (await real()).ownerSettings.sendPasswordCode(),
    resetPasswordWithCode: async (input) =>
      (await real()).ownerSettings.resetPasswordWithCode(input),
    setFirstPassword: async (input) => (await real()).ownerSettings.setFirstPassword(input),
    signOutEverywhere: async () => (await real()).ownerSettings.signOutEverywhere(),
    requestAccountDelete: async () => (await real()).ownerSettings.requestAccountDelete(),
    getNotificationPrefs: async () => (await real()).ownerSettings.getNotificationPrefs(),
    saveNotificationPrefs: async (input) =>
      (await real()).ownerSettings.saveNotificationPrefs(input),
    getOwnerPushKey: async () => (await real()).ownerSettings.getOwnerPushKey(),
    getDeviceAlerts: async (input) => (await real()).ownerSettings.getDeviceAlerts(input),
    turnOnDeviceAlerts: async (input) => (await real()).ownerSettings.turnOnDeviceAlerts(input),
    turnOffDeviceAlerts: async (input) => (await real()).ownerSettings.turnOffDeviceAlerts(input),
    testDeviceAlert: async (input) => (await real()).ownerSettings.testDeviceAlert(input),
    getPlan: async () => (await real()).ownerSettings.getPlan(),
    submitPlanPayment: async (input) => (await real()).ownerSettings.submitPlanPayment(input),
    setPlanNext: async (input) => (await real()).ownerSettings.setPlanNext(input),
    sendPlanNote: async (input) => (await real()).ownerSettings.sendPlanNote(input),
    sendPlanPhoto: async (input) => (await real()).ownerSettings.sendPlanPhoto(input),
    markPlanChatSeen: async () => (await real()).ownerSettings.markPlanChatSeen(),
    getStorage: async () => (await real()).ownerSettings.getStorage(),
    previewCleanup: async (input) => (await real()).ownerSettings.previewCleanup(input),
    runCleanup: async (input) => (await real()).ownerSettings.runCleanup(input),
    listStoredFiles: async () => (await real()).ownerSettings.listStoredFiles(),
    listFilePictures: async (input) => (await real()).ownerSettings.listFilePictures(input),
    deleteStoredFiles: async (input) => (await real()).ownerSettings.deleteStoredFiles(input),
    downloadStoredFiles: async (input) => (await real()).ownerSettings.downloadStoredFiles(input),
    createExport: async (input) => (await real()).ownerSettings.createExport(input),
    getExport: async (input) => (await real()).ownerSettings.getExport(input),
  };

  const ownerHome: OwnerHomeAdapter = {
    getHome: async () => (await real()).ownerHome.getHome(),
    getHomeTrends: async (input) => (await real()).ownerHome.getHomeTrends(input),
    getHomePeriod: async (input) => (await real()).ownerHome.getHomePeriod(input),
  };

  const ownerAsks: OwnerAsksAdapter = {
    listAsks: async () => (await real()).ownerAsks.listAsks(),
    getLimit: async () => (await real()).ownerAsks.getLimit(),
    listHelpers: async () => (await real()).ownerAsks.listHelpers(),
    getAsk: async (input) => (await real()).ownerAsks.getAsk(input),
    ask: async (input) => (await real()).ownerAsks.ask(input),
    answer: async (input) => (await real()).ownerAsks.answer(input),
    pinYes: async (input) => (await real()).ownerAsks.pinYes(input),
    stop: async (input) => (await real()).ownerAsks.stop(input),
    later: async (input) => (await real()).ownerAsks.later(input),
    use: async (input) => (await real()).ownerAsks.use(input),
    sent: async (input) => (await real()).ownerAsks.sent(input),
    returnItems: async (input) => (await real()).ownerAsks.returnItems(input),
  };
  const ownerSales: OwnerSalesAdapter = {
    getSales: async (input) => (await real()).ownerSales.getSales(input),
    getSalesWeek: async () => (await real()).ownerSales.getSalesWeek(),
    saveGoal: async (input) => (await real()).ownerSales.saveGoal(input),
    getCosts: async () => (await real()).ownerSales.getCosts(),
    saveCosts: async (input) => (await real()).ownerSales.saveCosts(input),
    makeSalesFile: async (input) => (await real()).ownerSales.makeSalesFile(input),
  };
  const ownerStock: OwnerStockAdapter = {
    getStock: async () => (await real()).ownerStock.getStock(),
    countStock: async (input) => (await real()).ownerStock.countStock(input),
    addStock: async (input) => (await real()).ownerStock.addStock(input),
    stopStock: async (input) => (await real()).ownerStock.stopStock(input),
  };

  const ownerDrawers: OwnerDrawersAdapter = {
    getMyDrawer: async () => (await real()).ownerDrawers.getMyDrawer(),
    openDrawer: async (input) => (await real()).ownerDrawers.openDrawer(input),
    countDrawer: async (input) => (await real()).ownerDrawers.countDrawer(input),
    moveCash: async (input) => (await real()).ownerDrawers.moveCash(input),
    listDrawers: async (input) => (await real()).ownerDrawers.listDrawers(input),
    getDrawer: async (input) => (await real()).ownerDrawers.getDrawer(input),
    lookAtDrawer: async (input) => (await real()).ownerDrawers.lookAtDrawer(input),
    skipDrawer: async (input) => (await real()).ownerDrawers.skipDrawer(input),
  };
  const ownerVouchers: OwnerVouchersAdapter = {
    listVouchers: async () => (await real()).ownerVouchers.listVouchers(),
    listReady: async () => (await real()).ownerVouchers.listReady(),
    createVoucher: async (input) => (await real()).ownerVouchers.createVoucher(input),
    changeVoucher: async (input) => (await real()).ownerVouchers.changeVoucher(input),
    turnVoucher: async (input) => (await real()).ownerVouchers.turnVoucher(input),
    removeVoucher: async (input) => (await real()).ownerVouchers.removeVoucher(input),
  };
  const ownerTeam: OwnerTeamAdapter = {
    getTeam: async () => (await real()).ownerTeam.getTeam(),
    addPerson: async (input) => (await real()).ownerTeam.addPerson(input),
    changePerson: async (input) => (await real()).ownerTeam.changePerson(input),
    newPin: async (input) => (await real()).ownerTeam.newPin(input),
    turnOffPerson: async (input) => (await real()).ownerTeam.turnOffPerson(input),
    turnOnPerson: async (input) => (await real()).ownerTeam.turnOnPerson(input),
    setMyPin: async (input) => (await real()).ownerTeam.setMyPin(input),
    setCashierLimit: async (input) => (await real()).ownerTeam.setCashierLimit(input),
    useThisDevice: async (input) => (await real()).ownerTeam.useThisDevice(input),
    linkDevice: async (input) => (await real()).ownerTeam.linkDevice(input),
    emailLink: async (input) => (await real()).ownerTeam.emailLink(input),
    unlinkDevice: async (input) => (await real()).ownerTeam.unlinkDevice(input),
    listActivity: async (input) => (await real()).ownerTeam.listActivity(input),
    getActivityToday: async () => (await real()).ownerTeam.getActivityToday(),
  };

  const ownerBoard: OwnerBoardAdapter = {
    getBoard: async () => (await real()).ownerBoard.getBoard(),
    setMade: async (input) => (await real()).ownerBoard.setMade(input),
    step: async (input) => (await real()).ownerBoard.step(input),
    undo: async (input) => (await real()).ownerBoard.undo(input),
    listItems: async () => (await real()).ownerBoard.listItems(),
    setSoldOut: async (input) => (await real()).ownerBoard.setSoldOut(input),
  };

  const ownerEditor: OwnerEditorAdapter = {
    getStorefrontDraft: async () => (await real()).ownerEditor.getStorefrontDraft(),
    saveStorefrontDraft: async (input) => (await real()).ownerEditor.saveStorefrontDraft(input),
    publishStorefront: async (input) => (await real()).ownerEditor.publishStorefront(input),
    discardStorefrontDraft: async () => (await real()).ownerEditor.discardStorefrontDraft(),
    createPreviewToken: async () => (await real()).ownerEditor.createPreviewToken(),
  };

  const onboarding: OnboardingAdapter = {
    getPlanOffer: async () => (await real()).onboarding.getPlanOffer(),
    saveSignupLead: async (input) => (await real()).onboarding.saveSignupLead(input),
    registerShop: async (input) => (await real()).onboarding.registerShop(input),
    getMyShop: async () => (await real()).onboarding.getMyShop(),
    trackEvent: async (input) => (await real()).onboarding.trackEvent(input),
    getOnboarding: async () => (await real()).onboarding.getOnboarding(),
    askToGoLive: async () => (await real()).onboarding.askToGoLive(),
    getShopLink: async () => (await real()).onboarding.getShopLink(),
    isSlugFree: async (input) => (await real()).onboarding.isSlugFree(input),
    changeShopLink: async (input) => (await real()).onboarding.changeShopLink(input),
  };

  const platform: PlatformAdapter = {
    getAdminToday: async () => (await real()).platform.getAdminToday(),
    listAdminShops: async (input) => (await real()).platform.listAdminShops(input),
    getAdminShop: async (input) => (await real()).platform.getAdminShop(input),
    getAdminInbox: async () => (await real()).platform.getAdminInbox(),
    markBillingSeen: async (input) => (await real()).platform.markBillingSeen(input),
    listLeads: async () => (await real()).platform.listLeads(),
    markLeadContacted: async (input) => (await real()).platform.markLeadContacted(input),
    approveGoLive: async (input) => (await real()).platform.approveGoLive(input),
    reviewPlanPayment: async (input) => (await real()).platform.reviewPlanPayment(input),
    undoPlanApproval: async (input) => (await real()).platform.undoPlanApproval(input),
    voidPlanPayment: async (input) => (await real()).platform.voidPlanPayment(input),
    notYetGoLive: async (input) => (await real()).platform.notYetGoLive(input),
    setTestShop: async (input) => (await real()).platform.setTestShop(input),
    setOfflineSales: async (input) => (await real()).platform.setOfflineSales(input),
    testPlan: async (input) => (await real()).platform.testPlan(input),
    recordPlanPayment: async (input) => (await real()).platform.recordPlanPayment(input),
    setShopPlan: async (input) => (await real()).platform.setShopPlan(input),
    setShopLink: async (input) => (await real()).platform.setShopLink(input),
    extendPlan: async (input) => (await real()).platform.extendPlan(input),
    sendPlanReminder: async (input) => (await real()).platform.sendPlanReminder(input),
    sendOwnerCode: async (input) => (await real()).platform.sendOwnerCode(input),
    sendBillingNote: async (input) => (await real()).platform.sendBillingNote(input),
    closeShop: async (input) => (await real()).platform.closeShop(input),
    reopenShop: async (input) => (await real()).platform.reopenShop(input),
    deleteShop: async (input) => (await real()).platform.deleteShop(input),
    createClientShop: async (input) => (await real()).platform.createClientShop(input),
    startSupport: async (input) => (await real()).platform.startSupport(input),
    endSupport: async () => (await real()).platform.endSupport(),
    listAdminPayments: async (input) => (await real()).platform.listAdminPayments(input),
    listOfflineDevices: async () => (await real()).platform.listOfflineDevices(),
    getTracking: async () => (await real()).platform.getTracking(),
    setTracking: async (input) => (await real()).platform.setTracking(input),
    retryTrackEvents: async () => (await real()).platform.retryTrackEvents(),
    sendTestEvent: async () => (await real()).platform.sendTestEvent(),
    getPlatformSetup: async () => (await real()).platform.getPlatformSetup(),
    savePlatformSetup: async (input) => (await real()).platform.savePlatformSetup(input),
    createSetupQrUpload: async (input) => (await real()).platform.createSetupQrUpload(input),
    confirmSetupQr: async (input) => (await real()).platform.confirmSetupQr(input),
  };

  const showcase: ShowcaseAdapter = {
    getShowcase: async () => (await real()).showcase.getShowcase(),
  };

  return {
    storefront,
    customerAuth,
    ownerOrders,
    ownerSamples,
    ownerAiSetup,
    ownerOffline,
    ownerCatalog,
    uploads,
    ownerMembers,
    ownerNews,
    ownerSettings,
    ownerHome,
    ownerTeam,
    ownerAsks,
    ownerDrawers,
    ownerVouchers,
    ownerStock,
    ownerSales,
    ownerBoard,
    ownerEditor,
    onboarding,
    platform,
    showcase,
  };
}
