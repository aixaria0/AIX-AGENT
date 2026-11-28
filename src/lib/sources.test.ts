import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { extractUrls, htmlToText, isPrivateAddress, publicHttpUrl } from "./sources.ts";

describe("public pages", () => {
  it("keeps public links and drops local ones", () => {
    assert.equal(publicHttpUrl("https://example.com/a"), "https://example.com/a");
    assert.equal(publicHttpUrl("http://127.0.0.1/secret"), null);
    assert.equal(publicHttpUrl("https://localhost/x"), null);
    assert.equal(publicHttpUrl("https://10.0.0.5/x"), null);
    assert.equal(publicHttpUrl("https://user:pass@example.com/"), null);
  });

  it("extracts up to three links from a message", () => {
    const urls = extractUrls("See https://example.com/a, and https://example.com/b. Also http://169.254.169.254/ and https://en.wikipedia.org/wiki/Cat");
    assert.deepEqual(urls, ["https://example.com/a", "https://example.com/b", "https://en.wikipedia.org/wiki/Cat"]);
  });

  it("turns html into text", () => {
    const text = htmlToText("<html><head><title>Hello</title><style>p{}</style></head><body><script>no</script><p>Real & words</p></body></html>");
    assert.match(text, /Hello/);
    assert.match(text, /Real & words/);
    assert.doesNotMatch(text, /no/);
  });

  it("flags private addresses", () => {
    assert.equal(isPrivateAddress("8.8.8.8"), false);
    assert.equal(isPrivateAddress("192.168.1.9"), true);
    assert.equal(isPrivateAddress("::1"), true);
  });
});
