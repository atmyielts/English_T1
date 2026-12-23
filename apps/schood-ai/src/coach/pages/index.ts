// Every coach page, in one chunk loaded on the first visit to /coach (routes.tsx):
// one request for the Mini App, and nothing in the main bundle.
export { CoachOne } from '../one/App.tsx';
export { CoachLink } from './Link.tsx';
export { CoachCertificates, CoachVerify } from './Certificates.tsx';
