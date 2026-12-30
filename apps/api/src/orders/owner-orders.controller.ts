import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  BasketLineSchema,
  BookingRulesSchema,
  CreateOwnerOrderInputSchema,
  EditOrderInputSchema,
  IsoDateSchema,
  IsoDateTimeSchema,
  ORDER_REASON_MAX,
  OrderStatusEnum,
  OWNER_NOTE_MAX,
  OwnerOrderPayloadSchema,
  PauseModeEnum,
  PaymentMethodEnum,
  SetDiscountInputSchema,
  type BoardOrder,
  type BookingRules,
  type ChatSummary,
  type CreateOwnerOrderInput,
  type DayLoad,
  type EditOrderInput,
  type OpenState,
  type OwnerOrder,
  type OwnerOrderCreated,
  type Payment,
  type OwnerQuote,
  type Schedule,
  type SetDiscountInput,
} from '@smartapp/core';
import { z } from 'zod';
import { Can, NotInHelp } from '../auth/decorators.js';
import { OrderReader } from './order-reader.js';
import { OrderSteps } from './order-steps.service.js';
import { OwnerOrdersService } from './owner-orders.service.js';

const ListQuerySchema = z
  .object({
    open: z.enum(['true']).optional(),
    from: IsoDateSchema.optional(),
    to: IsoDateSchema.optional(),
    // Any day (T126): a search that also finds finished orders; needs q.
    any: z.enum(['true']).optional(),
    // 300: a scanned receipt link is longer than anything typed (T151).
    q: z.string().max(300).optional(),
  })
  .refine(
    (v) =>
      v.open === 'true' ||
      (v.from !== undefined && v.to !== undefined) ||
      (v.any === 'true' && (v.q ?? '').trim() !== ''),
  );
type ListQuery = z.infer<typeof ListQuerySchema>;

const RangeQuerySchema = z.object({ from: IsoDateSchema, to: IsoDateSchema });
type RangeQuery = z.infer<typeof RangeQuerySchema>;

const FindQuerySchema = z.object({ code: z.string().min(1).max(300) });
type FindQuery = z.infer<typeof FindQuerySchema>;

const ProofQuerySchema = z.object({ path: z.string().min(1).max(200) });
type ProofQuery = z.infer<typeof ProofQuerySchema>;

const ReviewInputSchema = z
  .object({ approve: z.boolean(), rejectReason: z.string().max(200).optional() })
  .strict();
type ReviewInput = z.infer<typeof ReviewInputSchema>;

const RecordPaymentInputSchema = z
  .object({ method: PaymentMethodEnum, amount: z.number().int().positive().optional() })
  .strict();
type RecordPaymentInput = z.infer<typeof RecordPaymentInputSchema>;

const AdvanceInputSchema = z
  .object({
    toStatus: OrderStatusEnum,
    trackingUrl: z.union([z.url().max(500), z.literal('')]).optional(),
  })
  .strict();
type AdvanceInput = z.infer<typeof AdvanceInputSchema>;

const RescheduleInputSchema = z
  .object({ scheduledAt: IsoDateTimeSchema, override: z.boolean().optional() })
  .strict();
type RescheduleInput = z.infer<typeof RescheduleInputSchema>;

const NoteInputSchema = z.object({ note: z.string().max(OWNER_NOTE_MAX).nullable() }).strict();
type NoteInput = z.infer<typeof NoteInputSchema>;

const CancelInputSchema = z
  .object({ reason: z.string().max(ORDER_REASON_MAX), itemsGone: z.boolean().optional() })
  .strict();
type CancelInput = z.infer<typeof CancelInputSchema>;

const DeliveryInputSchema = z
  .object({
    provider: z.string().max(40).optional(),
    trackingUrl: z.union([z.url().max(500), z.literal('')]).optional(),
    riderName: z.string().max(60).optional(),
    riderPhone: z.string().max(20).optional(),
  })
  .strict();
type DeliveryInput = z.infer<typeof DeliveryInputSchema>;

const PauseInputSchema = z.object({ mode: PauseModeEnum }).strict();
type PauseInput = z.infer<typeof PauseInputSchema>;

const QuoteInputSchema = z
  .object({ payload: OwnerOrderPayloadSchema, orderId: z.string().max(40).optional() })
  .strict();
type QuoteInput = z.infer<typeof QuoteInputSchema>;

const ScheduleInputSchema = z
  .object({
    lines: z.array(BasketLineSchema.pick({ itemId: true, qty: true })).max(50),
    orderId: z.string().max(40).optional(),
  })
  .strict();
type ScheduleInput = z.infer<typeof ScheduleInputSchema>;

/**
 * api.md "Orders (owner)" (launch phase 5, T117). Reads need `orders:view`, the counter's work `orders:sell`,
 * a payment photo `payments:check`, pausing `orders:pause`, booking rules `orders:rules` (T227). An id
 * from another shop, or not an id at all, is Not found (rule 12).
 */
@Controller('owner')
export class OwnerOrdersController {
  constructor(
    @Inject(OwnerOrdersService) private readonly orders: OwnerOrdersService,
    @Inject(OrderSteps) private readonly steps: OrderSteps,
    @Inject(OrderReader) private readonly reader: OrderReader,
  ) {}

  @Get('orders')
  @Can('orders:view')
  listOrders(@Query({ schema: ListQuerySchema }) query: ListQuery): Promise<BoardOrder[]> {
    return this.orders.listOrders(
      query.open === 'true'
        ? { open: true, q: query.q }
        : query.any === 'true'
          ? { anyDay: true, q: query.q }
          : { from: query.from, to: query.to, q: query.q },
    );
  }

  @Get('orders/scheduled')
  @Can('orders:view')
  listScheduled(
    @Query({ schema: RangeQuerySchema }) query: RangeQuery,
  ): Promise<{ orders: BoardOrder[]; days: DayLoad[] }> {
    return this.orders.listScheduled(query.from, query.to);
  }

  @Get('orders/find')
  @Can('orders:view')
  findOrder(@Query({ schema: FindQuerySchema }) query: FindQuery): Promise<BoardOrder[]> {
    return this.orders.findOrder(query.code);
  }

  @Post('orders/quote')
  @HttpCode(200)
  @Can('orders:sell')
  quoteOwnerOrder(@Body({ schema: QuoteInputSchema }) body: QuoteInput): Promise<OwnerQuote> {
    return this.orders.quoteOwnerOrder(body.payload, body.orderId);
  }

  @Post('orders/schedule')
  @HttpCode(200)
  @Can('orders:sell')
  getOwnerSchedule(@Body({ schema: ScheduleInputSchema }) body: ScheduleInput): Promise<Schedule> {
    return this.orders.getOwnerSchedule(body.lines, body.orderId);
  }

  @Post('orders')
  @HttpCode(200)
  @Can('orders:sell')
  createOwnerOrder(
    @Body({ schema: CreateOwnerOrderInputSchema }) body: CreateOwnerOrderInput,
  ): Promise<OwnerOrderCreated> {
    return this.orders.createOwnerOrder(body);
  }

  @Get('orders/:id')
  @Can('orders:view')
  async getOrderDetail(@Param('id') id: string): Promise<OwnerOrder> {
    return this.reader.owner(await this.orders.getOrderDetail(id));
  }

  @Put('orders/:id')
  @Can('orders:sell')
  async editOrder(
    @Param('id') id: string,
    @Body({ schema: EditOrderInputSchema }) body: EditOrderInput,
  ): Promise<OwnerOrder> {
    return this.reader.owner(await this.orders.editOrder(id, body));
  }

  /** A discount on an open order, or none (T231). Taking one off works on Starter too; giving one is part of Pro. */
  @Put('orders/:id/discount')
  @Can('orders:sell')
  @NotInHelp()
  async setDiscount(
    @Param('id') id: string,
    @Body({ schema: SetDiscountInputSchema }) body: SetDiscountInput,
  ): Promise<OwnerOrder> {
    return this.reader.owner(await this.orders.setDiscount(id, body));
  }

  @Post('orders/:id/seen')
  @HttpCode(200)
  @Can('orders:view')
  markSeen(@Param('id') id: string): Promise<BoardOrder> {
    return this.orders.markSeen(id);
  }

  @Get('proofs')
  @Can('orders:view')
  getProofUrl(@Query({ schema: ProofQuerySchema }) query: ProofQuery): Promise<{ url: string }> {
    return this.orders.getProofUrl(query.path);
  }

  @Get('chats')
  @Can('orders:view')
  listChats(): Promise<ChatSummary[]> {
    return this.orders.listChats();
  }

  @Post('chats/:orderId/seen')
  @HttpCode(200)
  @Can('orders:view')
  markChatSeen(@Param('orderId') orderId: string): Promise<ChatSummary> {
    return this.orders.markChatSeen(orderId);
  }

  // The id is the order's: its waiting photo is the one answered.
  @Post('payments/:id/review')
  @HttpCode(200)
  @Can('payments:check')
  reviewPayment(
    @Param('id') id: string,
    @Body({ schema: ReviewInputSchema }) body: ReviewInput,
  ): Promise<Payment> {
    return this.steps.reviewPayment(id, body.approve, body.rejectReason);
  }

  @Post('orders/:id/payments')
  @HttpCode(200)
  @Can('orders:sell')
  recordPayment(
    @Param('id') id: string,
    @Body({ schema: RecordPaymentInputSchema }) body: RecordPaymentInput,
  ): Promise<Payment> {
    return this.steps.recordPayment(id, body.method, body.amount);
  }

  @Post('orders/:id/payments/give-back')
  @HttpCode(200)
  @Can('orders:sell')
  recordGiveBack(@Param('id') id: string): Promise<Payment> {
    return this.steps.recordGiveBack(id);
  }

  @Post('orders/:id/advance')
  @HttpCode(200)
  @Can('orders:sell')
  async advanceOrder(
    @Param('id') id: string,
    @Body({ schema: AdvanceInputSchema }) body: AdvanceInput,
  ): Promise<OwnerOrder> {
    return this.reader.owner(await this.steps.advance(id, body.toStatus, body.trackingUrl));
  }

  @Post('orders/:id/recall')
  @HttpCode(200)
  @Can('orders:sell')
  async recallOrder(@Param('id') id: string): Promise<OwnerOrder> {
    return this.reader.owner(await this.steps.recall(id));
  }

  @Get('orders/:id/schedule')
  @Can('orders:view')
  getRescheduleSchedule(@Param('id') id: string): Promise<Schedule> {
    return this.orders.getRescheduleSchedule(id);
  }

  @Post('orders/:id/reschedule')
  @HttpCode(200)
  @Can('orders:sell')
  async rescheduleOrder(
    @Param('id') id: string,
    @Body({ schema: RescheduleInputSchema }) body: RescheduleInput,
  ): Promise<OwnerOrder> {
    return this.reader.owner(
      await this.orders.rescheduleOrder(id, body.scheduledAt, body.override ?? false),
    );
  }

  @Patch('orders/:id/note')
  @Can('orders:sell')
  async saveOwnerNote(
    @Param('id') id: string,
    @Body({ schema: NoteInputSchema }) body: NoteInput,
  ): Promise<OwnerOrder> {
    return this.reader.owner(await this.orders.saveOwnerNote(id, body.note));
  }

  @Post('orders/:id/cancel')
  @HttpCode(200)
  @Can('orders:sell')
  async cancelOrder(
    @Param('id') id: string,
    @Body({ schema: CancelInputSchema }) body: CancelInput,
  ): Promise<OwnerOrder> {
    return this.reader.owner(await this.steps.cancel(id, body.reason, null, body.itemsGone));
  }

  @Patch('orders/:id/delivery')
  @Can('orders:sell')
  async saveDeliveryInfo(
    @Param('id') id: string,
    @Body({ schema: DeliveryInputSchema }) body: DeliveryInput,
  ): Promise<OwnerOrder> {
    return this.reader.owner(await this.orders.saveDeliveryInfo(id, body));
  }

  @Get('booking-rules')
  @Can('orders:view')
  getBookingRules(): Promise<BookingRules> {
    return this.orders.getBookingRules();
  }

  @Put('booking-rules')
  @Can('orders:rules')
  saveBookingRules(
    @Body({ schema: BookingRulesSchema }) body: BookingRules,
  ): Promise<BookingRules> {
    return this.orders.saveBookingRules(body);
  }

  @Post('pause')
  @HttpCode(200)
  @Can('orders:pause')
  setPause(@Body({ schema: PauseInputSchema }) body: PauseInput): Promise<OpenState> {
    return this.orders.setPause(body.mode);
  }
}
