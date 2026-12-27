/**
 * Whether this page load came from a password-reset email. Read once, at start-up,
 * because the auth client removes these details from the address bar.
 * Expired links arrive with an error code instead of a recovery session.
 */
const details = `${window.location.hash}&${window.location.search}`;
const recoveryVisit = /[#?&]type=recovery\b/.test(details) || /[#?&]error_code=otp_expired\b/.test(details);

export const isRecoveryVisit = () => recoveryVisit;
