import type { CheckpointDefinition } from "../checkpoint-domain";
import { processDraft } from "../process-domain";
import { WEBSITE_MOT_KEY } from "../website-mot-domain";

type Question = CheckpointDefinition["questions"][number];

function question(key: string, label: string, type: Question["type"] = "text", required = true): Question {
  return { key, label, type, required };
}

function check(
  key: string, label: string, instructions: string, questions: Question[] = [], allowNotApplicable = false,
): CheckpointDefinition {
  return { key, label, instructions, questions, allowNotApplicable, reportable: true };
}

function section(key: string, title: string, description: string, checkpoints: CheckpointDefinition[]) {
  return {
    itemId: `${WEBSITE_MOT_KEY}-${key}`,
    title, description, sopUrl: null, estimatedHours: null,
    checkpointSpec: { evidenceRequired: false, checkpoints },
  };
}

export const websiteMotDraft = processDraft.parse({
  editVersion: 0,
  name: "GCW Website MOT – WordPress",
  description: "£100 + VAT, one-off. Review one WordPress site and prepare a one-page client report.",
  changeSummary: "Initial WordPress MOT checklist with structured evidence and findings.",
  rules: [],
  items: [
    section("backup", "Backup first", "Confirm a usable, off-site pre-work backup before making any changes. Stop maintenance and record the reason if you cannot confirm it.", [
      check("pre-work-backup", "Pre-work files and database backup", "Take a full files and database backup and keep it off-site. Record the storage reference without credentials or private access links.", [
        question("confirmed", "Usable off-site backup confirmed", "boolean"),
        question("location", "Off-site backup reference"),
      ]),
      check("existing-backups", "Existing backup routine", "Record whether there is a routine, how often it runs, and what evidence shows it works.", [
        question("routine", "Existing backup routine or none"), question("verification", "Verification and outcome"),
      ]),
    ]),
    section("updates", "Core, theme and plugin updates", "Review scope and compatibility after confirming the backup. Record what changed and anything deferred.", [
      check("core", "WordPress core", "Update to the latest compatible stable release and record the outcome.", [
        question("before", "Previous WordPress version"), question("after", "WordPress version after the check"),
      ]),
      check("theme", "Theme and child theme", "Update the active theme and child theme as appropriate. Check Divi or other theme overrides for regressions.", [
        question("theme-changes", "Theme updates and override checks"),
      ]),
      check("plugins", "Plugin updates", "Apply available in-scope updates and record exceptions or items requiring approval.", [
        question("updated", "Plugin updates and exceptions"),
      ]),
      check("plugin-support", "Plugin support, licences and vulnerabilities", "Flag abandoned plugins with no update for 12 months or more, unsupported plugins, lapsed licences and known vulnerabilities. Enter none where applicable.", [
        question("premium", "Premium plugins and licence status", "list"),
        question("unsupported", "Abandoned or unsupported plugins", "list"),
        question("vulnerable", "Known vulnerable plugins and proposed actions", "list"),
      ]),
      check("inactive", "Inactive extensions", "Remove inactive plugins and themes if safe and in scope. Retain one default theme as fallback.", [
        question("removed", "Removed items and fallback theme"),
      ]),
    ]),
    section("environment", "Server and environment", "Check hosting and domain settings. Leave MX records untouched.", [
      check("php", "PHP support", "Record the original PHP version and move to a supported version if the host and site allow it. Check the site after a change.", [
        question("php-before", "Original PHP version"), question("php-after", "Current PHP version"),
      ]),
      check("ssl", "TLS certificate", "Check that the certificate is valid and note the issuer or certificate type and expiry.", [
        question("valid", "Certificate valid", "boolean"), question("type", "Certificate type or issuer"),
        question("expiry", "Certificate expiry", "date"),
      ]),
      check("https", "HTTPS redirects and mixed content", "Check that HTTP redirects correctly and HTTPS pages load without mixed content.", [
        question("redirect", "HTTPS redirect in place", "boolean"), question("mixed", "Mixed content found", "boolean"),
      ]),
      check("dns", "Domain renewal and DNS", "Check renewal and the expected A and www records. Leave MX records untouched.", [
        question("renewal", "Domain renewal date", "date"), question("dns", "DNS observations"),
      ]),
      check("storage", "Hosting storage and database", "Compare hosting use and database size against the applicable limits. Record measurements in MB.", [
        question("limit", "Hosting allocation (MB)", "number", false),
        question("used", "Disk used (MB)", "number"), question("db", "Database size (MB)", "number"),
      ]),
    ]),
    section("security", "Security", "Record the outcome of each check and any remediation carried out within agreed scope.", [
      check("admins", "Administrator accounts", "Identify unknown admins and remove stale accounts where authorised. Avoid including credentials in evidence.", [
        question("accounts", "Administrator users reviewed", "list"), question("action", "Account findings and changes"),
      ]),
      check("login", "Login protection", "Check 2FA or login limiting and whether an account uses the username admin.", [
        question("protection", "Login protection in place"), question("username", "Account named admin present", "boolean"),
      ]),
      check("scan", "Malware and file integrity scan", "Run the available scan and record the result and any follow-up.", [question("results", "Scan results")]),
      check("file-editing", "Dashboard file editing", "Verify that dashboard file editing is disabled.", [question("disabled", "File editing disabled", "boolean")]),
      check("xmlrpc", "XML-RPC", "Check it is disabled if unused. Record the integration if it is still needed.", [
        question("disabled", "XML-RPC disabled", "boolean"), question("integration", "Integration that needs XML-RPC", "text", false),
      ]),
      check("permissions", "Configuration and permissions", "Review wp-config.php and file permissions. Record observations without copying secrets.", [question("observations", "Configuration and permission findings")]),
    ]),
    section("functionality", "Functionality", "Test the key customer journeys and record what was checked.", [
      check("forms", "Contact forms and email delivery", "Submit each contact form and confirm the message arrives. Record SMTP setup and any delivery exceptions.", [
        question("forms-tested", "Forms tested and delivery outcome", "list"), question("smtp", "SMTP setup", "text", false),
      ], true),
      check("checkout", "WooCommerce checkout", "On WooCommerce sites, use an approved test method to place a test order. Check payment gateway status and order emails.", [
        question("checkout", "Test order result"), question("payment", "Payment gateway status"), question("emails", "Order email outcome"),
      ], true),
      check("broken-links", "Broken-link crawl", "Crawl with Screaming Frog. List broken URLs or explicitly record none.", [question("broken", "URLs returning 404", "list")]),
      check("404", "404 page", "Check how a missing page responds and whether visitors can navigate back.", [question("behaviour", "404 page behaviour")]),
      check("privacy", "Cookie banner and privacy policy", "Check the intended cookie banner is present and record the public policy URL where available.", [
        question("banner", "Cookie banner present", "boolean"), question("policy-present", "Privacy policy present", "boolean"),
        question("policy", "Privacy policy URL", "url", false),
      ]),
    ]),
    section("performance", "Performance snapshot", "Record a point-in-time snapshot and identify the main opportunities.", [
      check("pagespeed", "PageSpeed Insights", "Test the homepage and one key page on mobile and desktop.", [
        question("home", "Homepage URL", "url"), question("home-mobile", "Homepage mobile score", "number"),
        question("home-desktop", "Homepage desktop score", "number"), question("page", "Key page URL", "url"),
        question("page-mobile", "Key page mobile score", "number"), question("page-desktop", "Key page desktop score", "number"),
      ]),
      check("cache", "Caching", "Confirm caching and check for overlapping or conflicting solutions.", [
        question("enabled", "Caching active", "boolean"), question("solution", "Caching solution and conflicts"),
      ]),
      check("images", "Oversized images", "Flag oversized images and where they are used. Enter none if there were no findings.", [question("images", "Image findings", "list")]),
    ]),
    section("visibility", "Visibility basics", "Review indexing, search visibility and analytics.", [
      check("indexing", "Search indexing setting", "Verify the Discourage search engines setting is appropriate for the site.", [
        question("discourage", "Discourage search engines enabled", "boolean"), question("expected", "Expected indexing behaviour", "text", false),
      ]),
      check("sitemap", "Sitemap", "Check whether a sitemap exists and note its public URL if available.", [
        question("exists", "Sitemap exists", "boolean"), question("url", "Sitemap URL", "url", false),
      ]),
      check("search-console", "Search Console", "Confirm association if access is available. Use Unable to check for an access limitation.", [
        question("connected", "Search Console connected", "boolean"),
      ]),
      check("analytics", "Analytics", "Confirm analytics events are firing where expected.", [question("firing", "Analytics firing", "boolean")], true),
    ]),
    section("bilingual", "Bilingual site checks", "For a single-language site mark the applicable checkpoints Not applicable and record the reason.", [
      check("language-plugin", "Translation plugin and switcher", "Check WPML or Polylang updates and verify the language switcher.", [
        question("plugin", "Translation plugin and version"), question("switcher", "Language switcher works", "boolean"),
      ], true),
      check("translations", "Key page translations", "Spot-check the pages most important to visitors and record the outcome.", [question("pages", "Key pages checked and outcomes", "list")], true),
      check("translation-queue", "Translation coverage", "Identify translations in progress and pages where translation has not started. Enter none where appropriate.", [
        question("in-progress", "Pages with translation in progress", "list"), question("not-started", "Pages with translation not started", "list"),
      ], true),
    ]),
  ],
});
