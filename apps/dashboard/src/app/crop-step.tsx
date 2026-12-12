import * as React from 'react';
import { MinusIcon, PlusIcon, RotateCcwIcon, RotateCwIcon, TriangleAlertIcon } from 'lucide-react';
import { settingsWords } from '@smartapp/core';
import { cropTurnedImage, dataUrlToBlob } from '@smartapp/data';
import { Button } from '@smartapp/ui/components/button';
import { ButtonGroup, ButtonGroupText } from '@smartapp/ui/components/button-group';
import { Cropper, CropperArea, CropperImage } from '@smartapp/ui/components/cropper';
import { AsyncButton } from '@smartapp/ui/compositions/async-button';
import {
  ResponsiveDialog,
  ResponsiveDialogFooter,
} from '@smartapp/ui/compositions/responsive-dialog';

const U = settingsWords.upload;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

export interface CropShape {
  // Width over height: 1 for a square prize or menu photo.
  aspect: number;
  // The longest side kept, in pixels (the shared upload step makes it smaller again when needed).
  side: number;
  // T156: a white border on each side as a share of the side (the payment QR), the smallest crop that
  // still looks sharp (a note shows under it), and the step's own help line.
  pad?: number | undefined;
  minSide?: number | undefined;
  help?: string | undefined;
}

interface PixelArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

// Read the data: picture here, not with fetch: the live sites' rules (CSP connect-src) block fetching a
// data: address, so "Use photo" failed on staging while it worked locally.
function dataUrlToFile(dataUrl: string, name: string): File {
  const blob = dataUrlToBlob(dataUrl);
  return new File([blob], name, { type: blob.type || 'image/png' });
}

/**
 * The crop step on the shared photo row (decision T107): the installed DiceUI Cropper in a dialog on
 * desktop and a bottom sheet on phone, with zoom buttons for people who can't pinch. Hands back the
 * cropped photo as a file for the shared upload step.
 */
export function CropStep({
  src,
  shape,
  busy,
  onCancel,
  onCropped,
}: {
  // The picked photo (a blob: address); null keeps the step closed.
  src: string | null;
  shape: CropShape;
  busy: boolean;
  onCancel: () => void;
  onCropped: (file: File) => void;
}) {
  return (
    <ResponsiveDialog
      open={src !== null}
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
      title={U.cropTitle}
      description={shape.help ?? U.cropHelp}
    >
      {src ? (
        // A new photo starts again at the middle with no zoom.
        <CropBody
          key={src}
          src={src}
          shape={shape}
          busy={busy}
          onCancel={onCancel}
          onCropped={onCropped}
        />
      ) : null}
    </ResponsiveDialog>
  );
}

function CropBody({
  src,
  shape,
  busy,
  onCancel,
  onCropped,
}: {
  src: string;
  shape: CropShape;
  busy: boolean;
  onCancel: () => void;
  onCropped: (file: File) => void;
}) {
  const [crop, setCrop] = React.useState({ x: 0, y: 0 });
  const [zoom, setZoom] = React.useState(1);
  const [rotation, setRotation] = React.useState(0);
  const [area, setArea] = React.useState<PixelArea | null>(null);
  const [cropping, setCropping] = React.useState(false);
  const [failed, setFailed] = React.useState(false);

  // The crop's short side when it is under the size that looks sharp (T156).
  const short = area ? Math.round(Math.min(area.width, area.height)) : null;
  const small = short !== null && shape.minSide && short < shape.minSide ? short : null;

  const apply = async () => {
    if (!area) return;
    setCropping(true);
    try {
      const width = Math.min(shape.side, Math.round(area.width));
      const height = Math.round(width / shape.aspect);
      const options = { rotation, pad: shape.pad };
      onCropped(
        dataUrlToFile(await cropTurnedImage(src, area, width, height, options), 'photo.webp'),
      );
    } catch {
      setFailed(true);
    } finally {
      setCropping(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="relative h-72 overflow-hidden rounded-xl border border-border bg-muted">
        <Cropper
          aspectRatio={shape.aspect}
          crop={crop}
          zoom={zoom}
          rotation={rotation}
          onRotationChange={setRotation}
          minZoom={MIN_ZOOM}
          maxZoom={MAX_ZOOM}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropAreaChange={(_, pixels) => setArea(pixels)}
          role="group"
          aria-label={U.cropArea}
          className="size-full"
        >
          <CropperImage src={src} alt="" crossOrigin="anonymous" />
          <CropperArea />
        </Cropper>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <ButtonGroup aria-label={U.zoom}>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11"
            aria-label={U.zoomOut}
            disabled={zoom <= MIN_ZOOM}
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - 0.25))}
          >
            <MinusIcon />
          </Button>
          <ButtonGroupText className="h-11 w-16 justify-center bg-background tabular-nums">
            {zoom.toFixed(1)}×
          </ButtonGroupText>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11"
            aria-label={U.zoomIn}
            disabled={zoom >= MAX_ZOOM}
            onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + 0.25))}
          >
            <PlusIcon />
          </Button>
        </ButtonGroup>
        <ButtonGroup>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11"
            aria-label={U.rotateLeft}
            onClick={() => setRotation((r) => (r + 270) % 360)}
          >
            <RotateCcwIcon />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            className="size-11"
            aria-label={U.rotateRight}
            onClick={() => setRotation((r) => (r + 90) % 360)}
          >
            <RotateCwIcon />
          </Button>
        </ButtonGroup>
      </div>
      {small ? (
        <p className="flex items-start gap-1.5 text-xs font-medium text-warning-text">
          <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {U.small(small, shape.minSide ?? 0)}
        </p>
      ) : null}
      {failed ? (
        <p role="alert" className="text-xs font-medium text-destructive-text">
          {U.unreadable}
        </p>
      ) : null}
      <ResponsiveDialogFooter>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" className="h-11 md:h-9" onClick={onCancel}>
            {U.back}
          </Button>
          <AsyncButton
            type="button"
            status={cropping || busy ? 'loading' : 'idle'}
            busyLabel={U.shrinking}
            doneLabel={U.usePhoto}
            className="h-11 font-semibold md:h-9"
            disabled={!area}
            onClick={() => void apply()}
          >
            {U.usePhoto}
          </AsyncButton>
        </div>
      </ResponsiveDialogFooter>
    </div>
  );
}
