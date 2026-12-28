import { assertEquals, assert } from "https://deno.land/std@0.190.0/testing/asserts.ts";
import { generatePassword } from "../_shared/securePassword.ts";

Deno.test("initial and replacement passwords use secure randomness, not Math.random", () => {
  const original = Math.random;
  Math.random = () => { throw new Error("Insecure random source used"); };
  try {
    const passwords = Array.from({ length: 100 }, () => generatePassword());
    assertEquals(new Set(passwords).size, 100);
    assert(passwords.every(password => /^[A-HJ-NP-Za-km-z2-9!@#$%]{16}$/.test(password)));
  } finally { Math.random = original; }
});