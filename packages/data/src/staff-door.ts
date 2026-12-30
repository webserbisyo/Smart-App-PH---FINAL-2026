// The team's login on the shop's tablet or a work phone (T227): a face and four numbers, through NestJS `/staff`
// (docs/api.md "Staff login"). The device and the person ride in httpOnly cookies, like the owner's login.
import type { OpenLinkInput, PinInput, StaffDoor, StaffLoginInput } from '@smartapp/core';

export interface StaffDoorClient {
  /** What this browser may open now: nothing, the faces, or the person who is in. */
  door(): Promise<StaffDoor>;
  login(input: StaffLoginInput): Promise<StaffDoor>;
  /** After the first PIN: the person's own four numbers. */
  setPin(input: PinInput): Promise<StaffDoor>;
  /** Lock, or Switch person. An owner logged in here with their email is logged out too. */
  lock(): Promise<StaffDoor>;
  /** The owner's one-time link or QR: this browser is the team's from now on. */
  openLink(input: OpenLinkInput): Promise<StaffDoor>;
}
