import { captureEmailLink } from './authCallback';

/* The first thing the page runs (see main.tsx): a sign-in link leaves the address before analytics, ads or the router look at it. */
captureEmailLink();
