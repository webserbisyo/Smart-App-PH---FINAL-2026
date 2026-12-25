import { jsonLdText, type JsonLd as JsonLdData } from '@smartapp/core/seo.js';

/** Structured data for search engines (T213), drawn on the server with the page; never sent as JS. */
export function JsonLd({ data }: { data: JsonLdData }) {
  return (
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdText(data) }} />
  );
}
