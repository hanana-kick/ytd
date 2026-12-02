# Publication boundary and read-back contract

Reference pages, examples and source documents are read-only unless the user explicitly authorizes editing that exact destination. A skill improvement, a reference link, or permission to read a page never authorizes a write. Do not publish to any service as a side effect of testing YTD. Tests use synthetic data only.

The final Markdown is generated, not re-authored by the publishing agent. Source status (`partial`, `blocked`, `verified-within-scope`), local gate status and destination delivery status are different. A source-partial record can be fully delivered. A missing source caption, truncated copied log, missing block or failed upload cannot be described as fully delivered. Do not insert a failure-message placeholder in place of collected raw text. If the source acquisition itself was truncated, retain exactly what was acquired and explicitly mark the missing remainder; do not call that a full original.

## Prepare

Use the existing finalize and validate commands. Both must pass on the same current files. Then prepare a deterministic, local-only publication plan from the exact generated document:

```sh
node scripts/publication.mjs prepare "$YTD_RUN" DESTINATION native-h3
```

Use `markdown` if the destination supports H4 headings. `native-h3` maps only H4 subrecord headings to bold paragraphs for block systems with at most three native heading levels; H2/H3, opening quotes, paragraphs and the four evidence sections retain their hierarchy. Never add a body H1 or promote H4 to another evidence H3. Internal generated comment markers are omitted from visible blocks.

The plan contains ordered block types and canonical Markdown inline text, code language and literal code text, document/plan digests and bounded block-index batches. Code payloads are split on Unicode character boundaries (default at most 1,600 UTF-16 units per block), including trailing newline content. Concatenating the parts of each original code fence yields the exact normalized original. Do not add separator characters or rewrite code contents. The `markdown` profile is also a logical block plan; it does not mean each code fragment is independent Markdown.

## Transport

Only use a destination and API authorized by the user. The provider adapter must implement canonical inline-Markdown to native rich-text conversion, provider-specific rich-text/request byte limits, and actual read-back normalization. Inline text is not literal Markdown when placed in native rich-text blocks: preserve bold, links and inline code, and reconstruct the canonical representation from the actual returned rich text. Split long rich-text runs without truncating, dropping annotations or changing paragraph boundaries. If the adapter cannot do this faithfully, do not publish through that adapter. Deliver the validated local file and describe the limitation instead.

Transfer original linked evidence or retain verified accessible links at the destination. Resolve relative run links to the authorized uploaded originals; verify the actual attached bytes against their source hashes and record the link mapping. Normalize uploaded links to the corresponding original relative link only after verifying that mapping. Never silently leave local temporary paths as usable remote links. Keep raw evidence, staging and manifests until verified.

Send the planned blocks in order and respect the provider's actual request and rate limits. Save each submitted batch and its returned native block IDs in temporary staging. On an ambiguous response or timeout, read the destination and reconcile exact existing content/IDs before retrying. Retry only confirmed missing blocks; never blindly append the whole document again. If a transfer fails, retain the local document and failure details outside the document body. Do not claim successful publication; do not overwrite unrelated destination content.

## Verify actual destination content

Retrieve all destination blocks for the authorized archive body, following every pagination cursor. Include actual native block IDs and actual normalized inline content; retrieve nested blocks when used. An outbound plan, an acknowledgement, a truncated page preview or a self-authored reconstruction is not read-back evidence. If full retrieval or faithful normalization is unavailable, the destination remains unverified.

Write a JSON receipt from the actual read-back into temporary staging:

```json
{
  "destination": "the-exact-authorized-destination-id",
  "complete": true,
  "plan_sha256": "copy-current-plan-digest",
  "blocks": [
    {
      "remote_id": "actual-provider-block-id",
      "type": "quote",
      "text": "canonical inline Markdown reconstructed from the actual block"
    }
  ]
}
```

Include one row per actual block, in returned order, with `level` for `heading` and `language` for `code`. Omit those fields for other types. This shortened example is not a complete receipt and cannot pass.

```sh
node scripts/publication.mjs verify "$YTD_RUN" DESTINATION native-h3 /absolute/temporary/readback.json
```

The local verifier revalidates the run and document digest, reconstructs the current plan, and checks destination ID, completeness, plan identity, native IDs, block count, order, type, heading level, code language and exact text (EOL normalization only). It writes `publication-verification.json`. Wrong ordering, duplicates, inserted H1s, missing caption blocks and truncated code fail. A `publication_content: verified` result verifies the supplied read-back content, not the remote authenticity of a receipt, authorization or attachment availability. It is not a remote API client. Actual remote reads, verified attachments and the user's permitted destination are still mandatory before reporting publication success.

Do not create or modify a reference Notion page to test this workflow. There is no automatic Notion writer or other remote writer in the skill.
