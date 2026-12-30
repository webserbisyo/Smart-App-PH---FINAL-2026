import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import {
  BoardSoldOutInputSchema,
  BoardStepInputSchema,
  LineMadeInputSchema,
  type BoardItem,
  type BoardSoldOutInput,
  type BoardStepInput,
  type KitchenBoard,
  type LineMadeInput,
} from '@smartapp/core';
import { Can, NeedsPro } from '../auth/decorators.js';
import { BoardReader } from './board-reader.js';
import { BoardService } from './board.service.js';

/**
 * api.md "Kitchen and packing (Pro)" (T228). The only routes a kitchen login may call: no answer here has a price, a
 * mobile number, an address or anything about the payment. Every write to the board answers the whole board as it is after it,
 * so a tablet never needs a second call to be right.
 */
@Controller('owner/board')
@Can('board:work')
@NeedsPro()
export class BoardController {
  constructor(
    @Inject(BoardReader) private readonly reader: BoardReader,
    @Inject(BoardService) private readonly board: BoardService,
  ) {}

  @Get()
  getBoard(): Promise<KitchenBoard> {
    return this.reader.board();
  }

  @Post('lines/:id')
  @HttpCode(200)
  setMade(
    @Param('id') id: string,
    @Body({ schema: LineMadeInputSchema }) body: LineMadeInput,
  ): Promise<KitchenBoard> {
    return this.board.setMade(id, body.made);
  }

  @Post('orders/:id/step')
  @HttpCode(200)
  step(
    @Param('id') id: string,
    @Body({ schema: BoardStepInputSchema }) body: BoardStepInput,
  ): Promise<KitchenBoard> {
    return this.board.step(id, body.to);
  }

  @Post('orders/:id/undo')
  @HttpCode(200)
  undo(@Param('id') id: string): Promise<KitchenBoard> {
    return this.board.undo(id);
  }

  // The counter sees what ran out too, so a cashier may say so.
  @Get('items')
  @Can('menu:sold_out')
  listItems(): Promise<BoardItem[]> {
    return this.board.listItems();
  }

  @Put('items/:id/sold-out')
  @Can('menu:sold_out')
  setSoldOut(
    @Param('id') id: string,
    @Body({ schema: BoardSoldOutInputSchema }) body: BoardSoldOutInput,
  ): Promise<BoardItem> {
    return this.board.setSoldOut(id, body);
  }
}
