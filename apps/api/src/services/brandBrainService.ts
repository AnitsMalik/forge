import crypto from 'crypto';
import { db } from '../db/connection.js';
import type {
  BrandBrain,
  BrandBrainBusinessProfile,
  BrandBrainProduct,
  BrandBrainServiceOffering,
  BrandBrainTargetAudience,
  BrandBrainTone,
  BrandBrainWritingStyle,
  BrandBrainEmojiPreferences,
  BrandBrainHashtagPreferences,
  BrandBrainVisualIdentity,
  BrandBrainContentPillar,
} from '@socialforge/shared';

export class BrandBrainService {
  /**
   * Helper to parse JSON fields safely
   */
  private static parseJson<T>(val: unknown, fallback: T): T {
    if (!val) return fallback;
    if (typeof val === 'string') {
      try {
        return JSON.parse(val) as T;
      } catch {
        return fallback;
      }
    }
    return val as T;
  }

  /**
   * Retrieves or auto-initializes the unified Brand Brain for a brand.
   * If the brand_brain record does not yet exist, it creates one using the existing
   * brand and brand_kit records so no existing data is ever lost.
   */
  public static async getBrandBrain(brandId: string): Promise<BrandBrain> {
    const existing = await db('brand_brains').where({ brand_id: brandId }).first();

    if (existing) {
      return {
        id: existing.id,
        brandId: existing.brand_id,
        businessProfile: this.parseJson<BrandBrainBusinessProfile>(existing.business_profile, {
          name: 'Brand',
          description: '',
          industry: '',
        }),
        products: this.parseJson<BrandBrainProduct[]>(existing.products, []),
        services: this.parseJson<BrandBrainServiceOffering[]>(existing.services, []),
        usps: this.parseJson<string[]>(existing.usps, []),
        targetAudience: this.parseJson<BrandBrainTargetAudience>(existing.target_audience, {
          primary: 'General Audience',
          demographics: [],
        }),
        painPoints: this.parseJson<string[]>(existing.pain_points, []),
        brandValues: this.parseJson<string[]>(existing.brand_values, []),
        tone: this.parseJson<BrandBrainTone>(existing.tone, {
          formality: 'approachable',
          descriptors: ['modern', 'authentic'],
        }),
        writingStyle: this.parseJson<BrandBrainWritingStyle>(existing.writing_style, {
          guidelines: 'Clear, engaging, and professional social copy with active voice.',
          sentenceStructure: 'balanced',
          vocabularyLevel: 'accessible',
          pointOfView: 'first_person_plural',
        }),
        languages: this.parseJson<string[]>(existing.languages, ['English (US)']),
        ctaPreferences: this.parseJson<string[]>(existing.cta_preferences, [
          'Visit our website',
          'Explore the collection',
          'Tap the link in bio',
        ]),
        emojiPreferences: this.parseJson<BrandBrainEmojiPreferences>(existing.emoji_preferences, {
          usage: 'moderate',
          signatureEmojis: ['✨', '🌱', '💫'],
        }),
        hashtagPreferences: this.parseJson<BrandBrainHashtagPreferences>(existing.hashtag_preferences, {
          brandTag: '#SocialForge',
          defaultTags: [],
          bannedTags: [],
          maxCount: 5,
        }),
        topicsToAvoid: this.parseJson<string[]>(existing.topics_to_avoid, []),
        visualIdentity: this.parseJson<BrandBrainVisualIdentity>(existing.visual_identity, {
          colors: {
            primary: '#E11D48',
            secondary: '#FB7185',
            accent: '#FBBF24',
            background: '#FFF1F2',
            text: '#1E293B',
          },
          fonts: {
            heading: 'Playfair Display',
            body: 'Plus Jakarta Sans',
          },
          logoUrls: {},
        }),
        contentPillars: this.parseJson<BrandBrainContentPillar[]>(existing.content_pillars, []),
        createdAt: existing.created_at,
        updatedAt: existing.updated_at,
      };
    }

    // Auto-seed from existing brand, tenant agencyWork, & brand_kit
    const brand = await db('brands').where({ id: brandId }).first();
    const brandKit = await db('brand_kits').where({ brand_id: brandId }).first();
    const tenant = brand?.tenant_id
      ? await db('tenants').where({ id: brand.tenant_id }).first()
      : null;
    const tenantSettings = this.parseJson<Record<string, any>>(tenant?.settings, {});

    const brandName = brand?.name || tenant?.name || 'Your Business';
    const industry =
      brand?.industry ||
      tenantSettings?.agencyIndustry ||
      'Business & Professional Services';
    const agencyWork =
      tenantSettings?.agencyWork ||
      tenantSettings?.businessWork ||
      '';
    const websiteUrl = brand?.website_url || `https://${brand?.slug || 'company'}.com`;

    return this.seedBrandBrainForBrand({
      brandId,
      brandName,
      industry,
      agencyWork,
      websiteUrl,
      brandKit,
    });
  }

  /**
   * Builds and inserts a domain-accurate Brand Brain based on the agency/brand's
   * actual industry and work description (no hardcoded skincare fallbacks).
   */
  public static async seedBrandBrainForBrand(
    params: {
      brandId: string;
      brandName: string;
      industry?: string | null;
      agencyWork?: string | null;
      websiteUrl?: string | null;
      brandKit?: any;
    },
    trx?: any
  ): Promise<BrandBrain> {
    const conn = trx || db;
    const brandName = (params.brandName || 'Your Business').trim();
    const industry = (params.industry || 'Business & Professional Services').trim();
    const agencyWork = (params.agencyWork || '').trim();
    const websiteUrl = params.websiteUrl || `https://${brandName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'company'}.com`;
    const brandTag = `#${brandName.replace(/[^a-zA-Z0-9]/g, '') || 'Brand'}`;
    const combinedSignal = `${brandName} ${industry} ${agencyWork}`.toLowerCase();

    const isTechSoftware =
      /\b(it|software|app|application|web|mobile|saas|cloud|dev|developer|development|tech|technology|erp|crm|ai|cyber|digital product|engineering|coding)\b/i.test(
        combinedSignal
      );
    const isMarketingAgency =
      /\b(marketing|advertising|branding|creative agency|seo|social media|pr|media agency|growth agency)\b/i.test(
        combinedSignal
      );
    const isEcommerce =
      /\b(ecommerce|e-commerce|retail|store|shop|fashion|apparel|product)\b/i.test(combinedSignal);
    const isFinance =
      /\b(finance|fintech|accounting|tax|wealth|banking|insurance|investment)\b/i.test(combinedSignal);
    const isEducation =
      /\b(education|edtech|school|academy|training|coaching|course|learning)\b/i.test(combinedSignal);
    const isHealthcare =
      /\b(health|medical|clinic|hospital|wellness|fitness|pharma|dental)\b/i.test(combinedSignal);
    const isRealEstate =
      /\b(real estate|property|architecture|construction|interior|housing)\b/i.test(combinedSignal);

    const parsedServices: BrandBrainServiceOffering[] = agencyWork
      ? agencyWork
          .split(/[,;\n•]+|\band\b/i)
          .map((s) => s.trim())
          .filter((s) => s.length >= 4)
          .slice(0, 6)
          .map((item) => ({
            id: crypto.randomUUID(),
            name: item.length > 64 ? `${item.slice(0, 61)}...` : item,
            description: `${brandName} delivers reliable ${item} tailored to client goals.`,
            deliverables: ['Consultation & Strategy', 'End-to-End Delivery', 'Ongoing Support'],
          }))
      : [];

    let defaultTagline = `${brandName} — ${industry} built for measurable client impact`;
    let defaultDescription =
      agencyWork ||
      `${brandName} operates in ${industry}, helping clients achieve reliable results through expert services and dedicated execution.`;
    let defaultUsps = [
      `Tailored ${industry} solutions built around client goals`,
      'Dedicated team delivering consistent quality and transparent communication',
      'Scalable results backed by real-world expertise',
    ];
    let defaultAudience = 'Business leaders, decision-makers, and organizations seeking trusted partners';
    let defaultValues = ['Client Success', 'Quality Execution', 'Transparency', 'Continuous Innovation'];
    let defaultToneDescriptors = ['professional', 'confident', 'helpful', 'authentic'];
    let defaultCtas = [
      `Connect with ${brandName} to discuss your project`,
      `Visit ${websiteUrl} to explore our services`,
      'Send us a message for a free consultation',
    ];
    let defaultEmojis = ['🚀', '✨', '💡', '✅', '📈'];
    let defaultTags = [brandTag, '#BusinessGrowth', '#Innovation', '#ClientSuccess'];
    let defaultPillars: BrandBrainContentPillar[] = [
      {
        id: crypto.randomUUID(),
        title: 'Services & Capabilities Spotlight',
        description: `Showcasing how ${brandName} solves real client challenges.`,
        weightPercentage: 40,
        sampleTopics: [`How ${brandName} helps clients scale`, 'Inside our service delivery process'],
      },
      {
        id: crypto.randomUUID(),
        title: 'Industry Insights & Practical Tips',
        description: `Actionable guidance and trends across ${industry}.`,
        weightPercentage: 35,
        sampleTopics: ['Top trends to watch this year', '3 common mistakes and how to avoid them'],
      },
      {
        id: crypto.randomUUID(),
        title: 'Client Wins & Behind the Scenes',
        description: 'Project highlights, team expertise, and client outcomes.',
        weightPercentage: 25,
        sampleTopics: ['Recent client transformation', 'Meet the team behind the work'],
      },
    ];

    if (isTechSoftware) {
      defaultTagline = `${brandName} — End-to-End IT Services & Custom Software Application Development`;
      defaultDescription =
        agencyWork ||
        `${brandName} is an IT and software development company providing comprehensive IT services and custom development for web, mobile, cloud, SaaS, and enterprise software applications.`;
      defaultUsps = [
        'Full-cycle custom software application development (Web, Mobile, Cloud & Enterprise)',
        'Scalable architecture, clean engineering, and security-first delivery',
        'Dedicated IT services, API integration, and long-term technical support',
        'Agile delivery built around measurable business ROI',
      ];
      defaultAudience =
        'Startups, SMEs, and enterprise leaders seeking reliable IT services and custom software application development';
      defaultValues = ['Engineering Excellence', 'Scalable Architecture', 'On-Time Delivery', 'Client-First Innovation'];
      defaultToneDescriptors = ['innovative', 'authoritative', 'solution-oriented', 'clear'];
      defaultCtas = [
        `Book a free technical consultation with ${brandName}`,
        `Let's build your next web, mobile, or enterprise app — message us today`,
        `Explore our IT & software development services at ${websiteUrl}`,
      ];
      defaultEmojis = ['💻', '🚀', '⚡', '🛠️', '☁️'];
      defaultTags = [brandTag, '#SoftwareDevelopment', '#ITServices', '#AppDevelopment', '#TechSolutions'];
      defaultPillars = [
        {
          id: crypto.randomUUID(),
          title: 'Custom Software & App Development',
          description: 'Web apps, mobile apps (iOS/Android), SaaS platforms, ERP/CRM, and enterprise systems.',
          weightPercentage: 40,
          sampleTopics: ['Custom web & mobile app architecture', 'Modernizing legacy business software'],
        },
        {
          id: crypto.randomUUID(),
          title: 'IT Services, Cloud & Automation',
          description: 'Cloud migration, API integrations, DevOps, cybersecurity, and managed IT support.',
          weightPercentage: 30,
          sampleTopics: ['How automation saves 20+ hours/week', 'Cloud scalability best practices'],
        },
        {
          id: crypto.randomUUID(),
          title: 'Case Studies & Engineering Insights',
          description: 'Client project breakthroughs, tech stack tips, and software ROI lessons.',
          weightPercentage: 30,
          sampleTopics: ['How custom software accelerates growth', 'Key checklist before building your app'],
        },
      ];
    } else if (isMarketingAgency) {
      defaultTagline = `${brandName} — Strategic Marketing & Creative Growth Agency`;
      defaultUsps = [
        'Data-backed marketing campaigns focused on measurable ROI',
        'Full-funnel creative, social media, SEO, and paid acquisition',
        'Transparent reporting and agile campaign optimization',
      ];
      defaultEmojis = ['📣', '🚀', '🎯', '✨', '📊'];
      defaultTags = [brandTag, '#DigitalMarketing', '#BrandGrowth', '#MarketingAgency', '#Strategy'];
      defaultCtas = [
        `Book a strategy call with ${brandName}`,
        `Ready to scale your brand? DM us today`,
        `See our client work at ${websiteUrl}`,
      ];
    } else if (isEcommerce) {
      defaultTags = [brandTag, '#OnlineShopping', '#NewArrivals', '#ShopNow', '#CustomerFavorite'];
      defaultEmojis = ['🛍️', '✨', '🔥', '📦', '⭐'];
    } else if (isFinance) {
      defaultTags = [brandTag, '#FinancialPlanning', '#Fintech', '#BusinessFinance', '#WealthStrategy'];
      defaultEmojis = ['📊', '💼', '✅', '📈', '🛡️'];
    } else if (isEducation) {
      defaultTags = [brandTag, '#Learning', '#Education', '#SkillGrowth', '#CareerSuccess'];
      defaultEmojis = ['🎓', '📚', '💡', '🚀', '✨'];
    } else if (isHealthcare) {
      defaultTags = [brandTag, '#Healthcare', '#Wellness', '#PatientCare', '#HealthyLiving'];
      defaultEmojis = ['💙', '🩺', '✨', '🌿', '✅'];
    } else if (isRealEstate) {
      defaultTags = [brandTag, '#RealEstate', '#Property', '#DreamHome', '#Architecture'];
      defaultEmojis = ['🏡', '🔑', '✨', '📍', '🏢'];
    }

    const brandKit = params.brandKit;
    const kitColors = brandKit
      ? this.parseJson(brandKit.primary_colors, {
          primary: '#7C3AED',
          secondary: '#2563EB',
          accent: '#10B981',
          background: '#0F172A',
          text: '#F8FAFC',
        })
      : {
          primary: '#7C3AED',
          secondary: '#2563EB',
          accent: '#10B981',
          background: '#0F172A',
          text: '#F8FAFC',
        };

    const kitFonts = brandKit
      ? this.parseJson(brandKit.fonts, { heading: 'Outfit', body: 'Plus Jakarta Sans' })
      : { heading: 'Outfit', body: 'Plus Jakarta Sans' };

    const kitTone = brandKit
      ? this.parseJson(brandKit.tone_of_voice, {
          formality: 'professional',
          descriptors: defaultToneDescriptors,
        })
      : { formality: 'professional', descriptors: defaultToneDescriptors };

    const kitHashtagsRaw = brandKit ? this.parseJson<string[]>(brandKit.hashtags_default, []) : [];
    const kitHashtags =
      Array.isArray(kitHashtagsRaw) && kitHashtagsRaw.length > 0 ? kitHashtagsRaw : defaultTags;

    const kitTaboosRaw = brandKit ? this.parseJson<string[]>(brandKit.taboo_words, []) : [];
    const kitTaboos = Array.isArray(kitTaboosRaw) ? kitTaboosRaw : [];

    const defaultBrain: BrandBrain = {
      id: crypto.randomUUID(),
      brandId: params.brandId,
      businessProfile: {
        name: brandName,
        tagline: defaultTagline,
        description: defaultDescription,
        industry,
        mission: `To empower clients with dependable ${industry} solutions that drive real growth.`,
        websiteUrl,
      },
      products: [],
      services:
        parsedServices.length > 0
          ? parsedServices
          : [
              {
                id: crypto.randomUUID(),
                name: isTechSoftware ? 'Custom Software & IT Services' : `${industry} Services`,
                description: defaultDescription,
                deliverables: isTechSoftware
                  ? ['Web & Mobile Applications', 'Enterprise Software & APIs', 'Cloud & IT Support']
                  : ['Strategy & Discovery', 'Full Execution', 'Ongoing Optimization'],
              },
            ],
      usps: defaultUsps,
      targetAudience: {
        primary: defaultAudience,
        demographics: ['Business Owners', 'Founders & Executives', 'Operations & Tech Leaders'],
        icpDescription: defaultAudience,
      },
      painPoints: isTechSoftware
        ? [
            'Outdated manual workflows and legacy systems slowing down operations',
            'Difficulty finding a reliable software engineering partner that delivers on time',
            'Disconnected apps and lack of scalable cloud/mobile software solutions',
          ]
        : [
            'Inconsistent quality and slow turnaround from generic vendors',
            'Difficulty scaling operations efficiently without sacrificing standards',
            'Lack of a proactive partner focused on measurable outcomes',
          ],
      brandValues: defaultValues,
      tone: {
        formality: (kitTone.formality as any) || 'professional',
        descriptors:
          Array.isArray(kitTone.descriptors) && kitTone.descriptors.length > 0
            ? kitTone.descriptors
            : defaultToneDescriptors,
        personalityTraits: ['Reliable', 'Expert', 'Solution-Driven', 'Approachable'],
      },
      writingStyle: {
        guidelines: `Write clear, authoritative, value-first social content grounded in ${brandName}'s real ${industry} work and client outcomes.`,
        sentenceStructure: 'balanced',
        vocabularyLevel: 'accessible',
        pointOfView: 'first_person_plural',
      },
      languages: ['English (US)'],
      ctaPreferences: defaultCtas,
      emojiPreferences: {
        usage: 'moderate',
        signatureEmojis: defaultEmojis,
        rules: 'Use 2-4 relevant emojis cleanly to structure hooks and key points.',
      },
      hashtagPreferences: {
        brandTag,
        defaultTags: kitHashtags,
        bannedTags: [],
        maxCount: 5,
      },
      topicsToAvoid: [...kitTaboos, 'Competitor bashing', 'Unverified exaggerated claims'],
      visualIdentity: {
        colors: kitColors,
        fonts: kitFonts,
        logoUrls: {},
      },
      contentPillars: defaultPillars,
    };

    const existing = await conn('brand_brains').where({ brand_id: params.brandId }).first();
    if (existing) {
      await conn('brand_brains')
        .where({ brand_id: params.brandId })
        .update({
          business_profile: JSON.stringify(defaultBrain.businessProfile),
          services: JSON.stringify(defaultBrain.services),
          usps: JSON.stringify(defaultBrain.usps),
          target_audience: JSON.stringify(defaultBrain.targetAudience),
          pain_points: JSON.stringify(defaultBrain.painPoints),
          brand_values: JSON.stringify(defaultBrain.brandValues),
          tone: JSON.stringify(defaultBrain.tone),
          writing_style: JSON.stringify(defaultBrain.writingStyle),
          cta_preferences: JSON.stringify(defaultBrain.ctaPreferences),
          emoji_preferences: JSON.stringify(defaultBrain.emojiPreferences),
          hashtag_preferences: JSON.stringify(defaultBrain.hashtagPreferences),
          content_pillars: JSON.stringify(defaultBrain.contentPillars),
          updated_at: new Date(),
        });
      return { ...defaultBrain, id: existing.id };
    }

    await conn('brand_brains').insert({
      id: defaultBrain.id,
      brand_id: params.brandId,
      business_profile: JSON.stringify(defaultBrain.businessProfile),
      products: JSON.stringify(defaultBrain.products),
      services: JSON.stringify(defaultBrain.services),
      usps: JSON.stringify(defaultBrain.usps),
      target_audience: JSON.stringify(defaultBrain.targetAudience),
      pain_points: JSON.stringify(defaultBrain.painPoints),
      brand_values: JSON.stringify(defaultBrain.brandValues),
      tone: JSON.stringify(defaultBrain.tone),
      writing_style: JSON.stringify(defaultBrain.writingStyle),
      languages: JSON.stringify(defaultBrain.languages),
      cta_preferences: JSON.stringify(defaultBrain.ctaPreferences),
      emoji_preferences: JSON.stringify(defaultBrain.emojiPreferences),
      hashtag_preferences: JSON.stringify(defaultBrain.hashtagPreferences),
      topics_to_avoid: JSON.stringify(defaultBrain.topicsToAvoid),
      visual_identity: JSON.stringify(defaultBrain.visualIdentity),
      content_pillars: JSON.stringify(defaultBrain.contentPillars),
    });

    return defaultBrain;
  }

  /**
   * Saves updates to the unified Brand Brain and syncs shared attributes to brand_kits
   */
  public static async updateBrandBrain(brandId: string, updates: Partial<BrandBrain>): Promise<BrandBrain> {
    // Ensure brain exists first
    await this.getBrandBrain(brandId);

    const updatePayload: Record<string, unknown> = {
      updated_at: new Date(),
    };

    if (updates.businessProfile) updatePayload.business_profile = JSON.stringify(updates.businessProfile);
    if (updates.products) updatePayload.products = JSON.stringify(updates.products);
    if (updates.services) updatePayload.services = JSON.stringify(updates.services);
    if (updates.usps) updatePayload.usps = JSON.stringify(updates.usps);
    if (updates.targetAudience) updatePayload.target_audience = JSON.stringify(updates.targetAudience);
    if (updates.painPoints) updatePayload.pain_points = JSON.stringify(updates.painPoints);
    if (updates.brandValues) updatePayload.brand_values = JSON.stringify(updates.brandValues);
    if (updates.tone) updatePayload.tone = JSON.stringify(updates.tone);
    if (updates.writingStyle) updatePayload.writing_style = JSON.stringify(updates.writingStyle);
    if (updates.languages) updatePayload.languages = JSON.stringify(updates.languages);
    if (updates.ctaPreferences) updatePayload.cta_preferences = JSON.stringify(updates.ctaPreferences);
    if (updates.emojiPreferences) updatePayload.emoji_preferences = JSON.stringify(updates.emojiPreferences);
    if (updates.hashtagPreferences) updatePayload.hashtag_preferences = JSON.stringify(updates.hashtagPreferences);
    if (updates.topicsToAvoid) updatePayload.topics_to_avoid = JSON.stringify(updates.topicsToAvoid);
    if (updates.visualIdentity) updatePayload.visual_identity = JSON.stringify(updates.visualIdentity);
    if (updates.contentPillars) updatePayload.content_pillars = JSON.stringify(updates.contentPillars);

    await db('brand_brains').where({ brand_id: brandId }).update(updatePayload);

    // Keep legacy brand_kits in sync for backward compatibility
    const kitUpdates: Record<string, unknown> = { updated_at: new Date() };
    if (updates.tone) {
      kitUpdates.tone_of_voice = JSON.stringify({
        formality: updates.tone.formality,
        descriptors: updates.tone.descriptors,
      });
    }
    if (updates.visualIdentity?.colors) {
      kitUpdates.primary_colors = JSON.stringify(updates.visualIdentity.colors);
    }
    if (updates.visualIdentity?.fonts) {
      kitUpdates.fonts = JSON.stringify(updates.visualIdentity.fonts);
    }
    if (updates.hashtagPreferences?.defaultTags) {
      kitUpdates.hashtags_default = JSON.stringify(updates.hashtagPreferences.defaultTags);
    }
    if (updates.topicsToAvoid) {
      kitUpdates.taboo_words = JSON.stringify(updates.topicsToAvoid);
    }
    if (updates.targetAudience?.demographics) {
      kitUpdates.target_audiences = JSON.stringify(updates.targetAudience.demographics);
    }

    if (Object.keys(kitUpdates).length > 1) {
      await db('brand_kits').where({ brand_id: brandId }).update(kitUpdates);
    }

    // Keep brand table in sync (websiteUrl, industry, name)
    if (updates.businessProfile) {
      const brandUpdates: Record<string, unknown> = {};
      if (updates.businessProfile.websiteUrl !== undefined) {
        brandUpdates.website_url = updates.businessProfile.websiteUrl;
      }
      if (updates.businessProfile.industry !== undefined) {
        brandUpdates.industry = updates.businessProfile.industry;
      }
      if (Object.keys(brandUpdates).length > 0) {
        await db('brands').where({ id: brandId }).update(brandUpdates);
      }
    }

    return this.getBrandBrain(brandId);
  }

  /**
   * CENTRALIZED BRAND BRAIN AI CONTEXT GENERATOR
   * Every AI generation across the platform (copywriting, posters, storyboards, campaigns)
   * must call this method to retrieve the single source of truth for brand intelligence.
   */
  public static buildAiContextPrompt(
    brain: BrandBrain,
    options?: {
      platform?: string;
      campaignGoal?: string;
      contentPillar?: string;
    }
  ): string {
    const bp = brain.businessProfile;
    const tone = brain.tone;
    const style = brain.writingStyle;
    const aud = brain.targetAudience;
    const emojis = brain.emojiPreferences;
    const hashtags = brain.hashtagPreferences;

    // Filter relevant pillar if specified
    const activePillars = options?.contentPillar
      ? brain.contentPillars.filter((p) => p.title.toLowerCase().includes(options.contentPillar!.toLowerCase()))
      : brain.contentPillars;

    return `
=== CENTRALIZED BRAND BRAIN GOVERNANCE CONTEXT ===
BRAND IDENTITY & MISSION:
- Brand Name: ${bp.name}
- Industry: ${bp.industry || 'General Industry'}
- Tagline: ${bp.tagline || 'Excellence and Innovation'}
- Core Mission: ${bp.mission || bp.description}
- Website: ${bp.websiteUrl || 'N/A'}

PRODUCTS & OFFERINGS:
${
  brain.products.length > 0
    ? brain.products.map((p) => `- ${p.name}: ${p.description}${p.price ? ` [Price: ${p.price}]` : ''}`).join('\n')
    : '- Core brand catalog'
}

SERVICES & CAPABILITIES:
${
  brain.services.length > 0
    ? brain.services
        .map((s) => `- ${s.name}: ${s.description}${s.deliverables ? ` (Deliverables: ${s.deliverables.join(', ')})` : ''}`)
        .join('\n')
    : '- Bespoke client solutions'
}

UNIQUE SELLING PROPOSITIONS (USPs):
${brain.usps.map((u) => `- ${u}`).join('\n')}

TARGET AUDIENCE & PAIN POINTS:
- Primary Audience: ${aud.primary}
- Demographics: ${aud.demographics.join(', ')}
${aud.icpDescription ? `- Ideal Customer Profile: ${aud.icpDescription}` : ''}
- Customer Pain Points Addressed:
${brain.painPoints.map((pp) => `  * ${pp}`).join('\n')}

CORE BRAND VALUES:
${brain.brandValues.map((v) => `- ${v}`).join('\n')}

VOICE, TONE & WRITING STYLE:
- Formality Level: ${tone.formality}
- Voice Descriptors: ${tone.descriptors.join(', ')}
- Personality Traits: ${(tone.personalityTraits || []).join(', ')}
- Writing Style Guidelines: ${style.guidelines}
- Point of View: ${style.pointOfView || 'first_person_plural (We, Our)'}
- Sentence Cadence: ${style.sentenceStructure || 'balanced'}
- Supported Languages: ${brain.languages.join(', ')}

CALLS TO ACTION (CTA PREFERENCES):
${brain.ctaPreferences.map((cta) => `- "${cta}"`).join('\n')}

EMOJI & HASHTAG USAGE RULES:
- Emoji Usage Policy: ${emojis.usage.toUpperCase()} (${emojis.signatureEmojis.join(' ')})
${emojis.rules ? `- Emoji Guidelines: ${emojis.rules}` : ''}
- Primary Brand Hashtag: ${hashtags.brandTag}
- Default Associated Hashtags: ${hashtags.defaultTags.join(' ')}
- Maximum Hashtags Recommended: ${hashtags.maxCount}

CONTENT PILLARS & THEMATIC GOALS:
${activePillars.map((cp) => `- [${cp.title}]: ${cp.description}`).join('\n')}

STRICT BRAND SAFETY & NEGATIVE CONSTRAINTS (MANDATORY):
- NEVER use or mention the following taboo words or topics under any circumstances:
  ${brain.topicsToAvoid.join(', ')}
- Banned Hashtags: ${hashtags.bannedTags.join(', ')}
- Legal Compliance: Adhere strictly to verified claims. Never promise unverified medical, financial, or miraculous guarantees.
==================================================
`.trim();
  }
}
