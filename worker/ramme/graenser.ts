// Rammens faste grænser for et realtidsrum (docs/klasse-b.md). Builderne ændrer dem ikke;
// worker-gaten tjekker, at de står her og ikke er større end fabrikkens lofter.

/** Største besked fra en klient i bytes (UTF-8). Større lukker forbindelsen (1009). */
export const MAX_BESKED_BYTES = 65_536;

/** Højst så mange samtidige forbindelser i ét rum. Den næste afvises (1013). */
export const MAX_FORBINDELSER_PR_RUM = 20;

/** Rate limit pr. forbindelse: højst RATE_MAX_BESKEDER i hvert vindue på RATE_VINDUE_MS. */
export const RATE_MAX_BESKEDER = 60;
export const RATE_VINDUE_MS = 1_000;

/** Højst så mange elementer i et rum. */
export const MAX_ELEMENTER_PR_RUM = 5_000;

/** Højst så mange bytes elementdata i et rum i alt. */
export const MAX_RUM_BYTES = 8 * 1024 * 1024;

/** Rummets data slettes efter så mange dage uden beskeder (Durable Object-alarm). */
export const INAKTIV_DAGE = 30;
export const INAKTIV_MS = INAKTIV_DAGE * 24 * 60 * 60 * 1000;

/** Alarmen fornyes højst så tit (skriver til storage), så travle rum ikke skriver ved hver besked. */
export const FORNY_ALARM_EFTER_MS = 60 * 60 * 1000;
