import * as React from 'react';
import { TabletIcon } from 'lucide-react';
import {
  callName,
  errorWords,
  handOverWords,
  teamWords,
  type DeviceLink,
  type TeamPerson,
} from '@smartapp/core';
import { errorCodeOf, useLinkDevice } from '@smartapp/data';
import { HandOver, HandOverSteps } from '@/app/hand-over';
import { useShop } from '@/app/shop';
import { dayInLine } from '@/app/team/when';
import { joinLink } from './join-link.js';

const W = teamWords.firstPin;

/**
 * The link to someone's own phone, made as this opens: read the message and send it, or let them scan. Their PIN is
 * never in it. `tablet` adds the way in on the shop's tablet: first when the shop has one.
 */
export function PersonLink({
  person,
  tablet = null,
}: {
  person: TeamPerson;
  tablet?: { ready: boolean } | null;
}) {
  const shop = useShop();
  const { mutate, isError, error } = useLinkDevice();
  const [made, setMade] = React.useState<DeviceLink | null>(null);
  const [now] = React.useState(() => new Date());
  const first = tablet?.ready ? 'tablet' : 'send';
  // The link is made when a way that needs it opens, so a shop that uses only its tablet lists no waiting phone.
  const asked = React.useRef(false);
  const ask = React.useCallback(
    (way: string) => {
      if (way === 'tablet' || asked.current) return;
      asked.current = true;
      mutate({ kind: 'own', staffId: person.id }, { onSuccess: setMade });
    },
    [mutate, person.id],
  );
  React.useEffect(() => ask(first), [ask, first]);
  const name = callName(person.name, []);
  const link = made ? joinLink(made.code) : null;
  return (
    <HandOver
      message={link && handOverWords.teamMessage({ name, shop: shop.name, link })}
      problem={isError ? errorWords(errorCodeOf(error)) : null}
      onWay={ask}
      to={name}
      link={link}
      name={name}
      note={`${handOverWords.pinApart} ${made ? W.linkUntil(name, dayInLine(made.until, now)) : ''}`}
      first={first}
      others={
        tablet
          ? [
              {
                id: 'tablet',
                label: handOverWords.tablet,
                icon: TabletIcon,
                content: tablet.ready ? (
                  <HandOverSteps steps={[W.tapFace(name), handOverWords.thenPin]} />
                ) : (
                  <p className="py-6 text-center text-base text-balance text-muted-foreground">
                    {W.noTablet}
                  </p>
                ),
              },
            ]
          : []
      }
    />
  );
}
