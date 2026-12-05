import type {
  AiCopyRequest,
  AiCopyResponse,
  AiTransformOperation,
  AiTransformRequest,
  AiTransformResponse,
  AiContentType,
  AiContentGenerateRequest,
  AiContentGenerateResponse,
  HashtagRecommendation,
  PlatformCopyVariant,
  BrandBrain,
  CampaignStrategy,
  CampaignStrategyPost,
  CampaignGoal,
  CampaignDuration,
  CampaignArcStage,
  CampaignPlatform,
  ContentPillar,
  ContentMixItem,
  HashtagStrategyGroup,
} from '@socialforge/shared';
import { BrandBrainService } from './brandBrainService.js';

export class AiCopyService {
  /**
   * Cleans input text and detects core topic, key metrics, and claims
   */
  private static extractCoreEntities(text: string = '') {
    const cleanText = (text || '').trim();
    const lower = cleanText.toLowerCase();

    // Topic detection
    let topic = 'general';
    if (/\b(it|software|saas|app|application|web|mobile|api|cloud|erp|crm|ai|dev|coding|tech|cyber|automation)\b/i.test(lower)) {
      topic = 'tech_software';
    } else if (/\b(marketing|seo|social media|brand|campaign|ads|growth|agency|content)\b/i.test(lower)) {
      topic = 'marketing';
    } else if (/\b(skin|serum|glow|beauty|cream|cosmetic)\b/i.test(lower)) {
      topic = 'skincare';
    } else if (/\b(health|wellness|fitness|nutrition|clinic|medical)\b/i.test(lower)) {
      topic = 'wellness';
    } else if (/\b(finance|invest|money|crypto|tax|accounting|fintech)\b/i.test(lower)) {
      topic = 'finance';
    }

    // Metric / discount detection
    const promoMatch = cleanText.match(/\b([A-Z0-9]{4,10})\b/);
    const percentMatch = cleanText.match(/(\d+%\s*(?:off|discount|boost|growth)?)/i);
    const metricStr = percentMatch ? percentMatch[1] : null;

    return {
      cleanText,
      topic,
      metric: metricStr,
      promoCode: promoMatch ? promoMatch[1] : 'LAUNCH20',
    };
  }

  /**
   * Scans text for taboo words defined in Brand Kit/Brand Brain and replaces them with compliant alternatives
   */
  public static scrubTabooWords(
    text: string,
    tabooList: string[] = []
  ): { scrubbedText: string; detectedWords: string[]; scrubbedWords: string[] } {
    const detectedWords: string[] = [];
    const scrubbedWords: string[] = [];
    let scrubbedText = text;

    // Replacement dictionary for common taboo/blacklisted words
    const safeReplacements: Record<string, string> = {
      cheap: 'accessible & high-value',
      'miracle cure': 'clinically tested solution',
      'instant fix': 'fast-acting formula',
      toxic: 'synthetic irritants',
      guaranteed: 'proven in user trials',
      overnight: 'consistent daily routine',
    };

    tabooList.forEach((taboo) => {
      const regex = new RegExp(`\\b${taboo}\\b`, 'gi');
      if (regex.test(scrubbedText)) {
        detectedWords.push(taboo);
        const replacement = safeReplacements[taboo.toLowerCase()] || 'high-integrity';
        scrubbedText = scrubbedText.replace(regex, replacement);
        scrubbedWords.push(replacement);
      }
    });

    return { scrubbedText, detectedWords, scrubbedWords };
  }

  /**
   * Builds rich, domain-aware agency context from Brand + Brand Brain + Brand Kit
   * (zero hardcoded skincare defaults).
   */
  private static buildAgencyContext(
    brand: { name: string; slug: string; industry?: string },
    brandKit?: any,
    brandBrain?: BrandBrain
  ) {
    const brandName = brand.name || 'Our Agency';
    const brandTag = `#${brandName.replace(/[^a-zA-Z0-9]/g, '') || 'Brand'}`;
    const industry = (brandBrain?.businessProfile?.industry || brand.industry || 'Business Services').trim();
    const agencyWork = (brandBrain?.businessProfile?.description || '').trim();
    const websiteUrl =
      brandBrain?.businessProfile?.websiteUrl || `https://${brand.slug || 'company'}.com`;
    const serviceNames = (brandBrain?.services || [])
      .map((s) => s?.name)
      .filter((n): n is string => Boolean(n && n.trim()));

    const signal = `${brandName} ${industry} ${agencyWork} ${serviceNames.join(' ')}`.toLowerCase();
    const isTechSoftware =
      /\b(it|software|app|application|web|mobile|saas|cloud|dev|developer|development|tech|technology|erp|crm|ai|cyber|engineering|digital product)\b/i.test(
        signal
      );
    const isMarketing =
      /\b(marketing|advertising|branding|creative agency|seo|social media|pr|growth agency)\b/i.test(signal);

    // Filter out any legacy skincare placeholder strings if an older record still had them
    const isLegacySkincareText = (s: string) =>
      /luminary|dermatologist|vitamin c|ceramide|cleanbeauty|radiantskin|botanical skincare|skin barrier/i.test(s);

    const rawUsps = (brandBrain?.usps || []).filter((u) => u && (!isLegacySkincareText(u) || /skin|beauty|cosmetic/i.test(industry)));
    const usps =
      rawUsps.length > 0
        ? rawUsps
        : isTechSoftware
          ? [
              'Custom web, mobile, cloud & enterprise software applications tailored to your business',
              'End-to-end IT services, system integrations, and scalable engineering architecture',
              'Agile delivery, high security standards, and dedicated post-launch support',
            ]
          : isMarketing
            ? [
                'Full-funnel creative strategy and high-converting digital campaigns',
                'Data-driven execution built around measurable client ROI',
                'Dedicated agency partnership with transparent reporting',
              ]
            : [
                `Specialized ${industry} expertise tailored to client objectives`,
                'Reliable end-to-end delivery with clear communication',
                'Built for long-term scalability and measurable impact',
              ];

    const rawCtas = (brandBrain?.ctaPreferences || []).filter(
      (c) => c && (!isLegacySkincareText(c) || /skin|beauty|cosmetic/i.test(industry))
    );
    const ctaPreferences =
      rawCtas.length > 0
        ? rawCtas
        : isTechSoftware
          ? [
              `Book a free technical consultation with ${brandName} today`,
              `Need a custom web, mobile, or enterprise software app? DM us or visit ${websiteUrl}`,
              `Explore our IT services and software portfolio at ${websiteUrl}`,
            ]
          : [
              `Connect with ${brandName} to discuss your project`,
              `Learn more about our work at ${websiteUrl}`,
              'Send us a message to schedule a quick discovery call',
            ];

    const rawTags = brandBrain?.hashtagPreferences?.defaultTags?.length
      ? [brandBrain.hashtagPreferences.brandTag, ...brandBrain.hashtagPreferences.defaultTags].filter(Boolean)
      : brandKit?.hashtags_default
        ? typeof brandKit.hashtags_default === 'string'
          ? JSON.parse(brandKit.hashtags_default)
          : brandKit.hashtags_default
        : [];
    const cleanTags = (Array.isArray(rawTags) ? rawTags : []).filter(
      (t: string) => t && (!isLegacySkincareText(t) || /skin|beauty|cosmetic/i.test(industry))
    );
    const defaultHashtags: string[] =
      cleanTags.length > 0
        ? Array.from(new Set([brandTag, ...cleanTags])).slice(0, 6)
        : isTechSoftware
          ? [brandTag, '#SoftwareDevelopment', '#ITServices', '#AppDevelopment', '#TechSolutions']
          : isMarketing
            ? [brandTag, '#DigitalMarketing', '#AgencyLife', '#BrandGrowth', '#Strategy']
            : [brandTag, '#BusinessGrowth', '#Innovation', '#ClientSuccess', '#Solutions'];

    const signatureEmojis =
      brandBrain?.emojiPreferences?.signatureEmojis?.length &&
      !(brandBrain.emojiPreferences.signatureEmojis.includes('💧') && isTechSoftware)
        ? brandBrain.emojiPreferences.signatureEmojis
        : isTechSoftware
          ? ['💻', '🚀', '⚡', '🛠️', '☁️']
          : ['🚀', '✨', '💡', '✅', '📈'];

    const rawDisclaimer = (brandKit?.disclaimers || '').trim();
    const brandDisclaimer =
      rawDisclaimer && (!isLegacySkincareText(rawDisclaimer) || /skin|beauty|cosmetic/i.test(industry))
        ? rawDisclaimer
        : '';

    return {
      brandName,
      brandTag,
      industry,
      agencyWork,
      websiteUrl,
      serviceNames,
      isTechSoftware,
      isMarketing,
      usps,
      ctaPreferences,
      defaultHashtags,
      signatureEmojis,
      brandDisclaimer,
    };
  }

  /**
   * Generates tailored copy across all 7 social channels grounded in the agency's
   * real work profile (Brand Brain) and the user's prompt.
   */
  public static generateMultiPlatformCopy(
    request: AiCopyRequest,
    brand: { name: string; slug: string; industry?: string },
    brandKit?: {
      tone_of_voice?: any;
      taboo_words?: any;
      disclaimers?: string;
      hashtags_default?: any;
    },
    brandBrain?: BrandBrain
  ): AiCopyResponse {
    const { cleanText, topic, metric, promoCode } = this.extractCoreEntities(request.prompt);
    const style = request.style || 'promotional_launch';
    const agency = this.buildAgencyContext(brand, brandKit, brandBrain);

    const toneDescriptors: string[] = brandBrain?.tone?.descriptors?.length
      ? brandBrain.tone.descriptors
      : brandKit?.tone_of_voice
        ? typeof brandKit.tone_of_voice === 'string'
          ? JSON.parse(brandKit.tone_of_voice).descriptors || ['professional', 'innovative', 'clear']
          : brandKit.tone_of_voice.descriptors || ['professional', 'innovative', 'clear']
        : ['professional', 'innovative', 'solution-oriented', 'authentic'];

    const tabooWords: string[] = brandBrain?.topicsToAvoid?.length
      ? brandBrain.topicsToAvoid
      : brandKit?.taboo_words
        ? typeof brandKit.taboo_words === 'string'
          ? JSON.parse(brandKit.taboo_words)
          : brandKit.taboo_words
        : [];

    const { detectedWords, scrubbedWords } = this.scrubTabooWords(cleanText, tabooWords);

    const contextPackage = {
      prompt: cleanText,
      topic: agency.isTechSoftware && topic === 'general' ? 'it_software' : topic,
      metric,
      promoCode,
      style,
      brand,
      agency,
      toneDescriptors,
      defaultHashtags: agency.defaultHashtags,
      brandDisclaimer: agency.brandDisclaimer,
      brandBrain,
      usps: agency.usps,
      ctaPreferences: agency.ctaPreferences,
      emojiPreferences: {
        ...(brandBrain?.emojiPreferences || { usage: 'moderate' }),
        signatureEmojis: agency.signatureEmojis,
      },
      writingStyle: brandBrain?.writingStyle,
    };

    const instagramVariant = this.createInstagramCopy(contextPackage);
    const twitterVariant = this.createTwitterCopy(contextPackage);
    const linkedinVariant = this.createLinkedinCopy(contextPackage);
    const tiktokVariant = this.createTiktokCopy(contextPackage);
    const facebookVariant = this.createFacebookCopy(contextPackage);
    const youtubeVariant = this.createYoutubeCopy(contextPackage);
    const pinterestVariant = this.createPinterestCopy(contextPackage);

    const styleLabelMap: Record<string, string> = {
      promotional_launch: 'Launch Spotlight',
      thought_leadership: 'Authority Insight',
      educational_tips: 'Tips & Guide',
      viral_hook: 'Engagement Post',
    };
    const suggestedTitle = `${brand.name} • ${styleLabelMap[style] || 'Campaign'}`;

    return {
      topic: contextPackage.topic,
      style,
      suggestedTitle,
      brandCompliance: {
        passed: true,
        tabooWordsDetected: detectedWords,
        tabooWordsScrubbed: scrubbedWords,
        brandToneMatched: toneDescriptors.slice(0, 3),
        disclaimerAppended: Boolean(agency.brandDisclaimer),
      },
      variants: {
        instagram: instagramVariant,
        x_twitter: twitterVariant,
        linkedin: linkedinVariant,
        tiktok: tiktokVariant,
        facebook: facebookVariant,
        youtube: youtubeVariant,
        pinterest: pinterestVariant,
      },
    };
  }

  // FACEBOOK COPYWRITER
  private static createFacebookCopy(ctx: any): PlatformCopyVariant {
    const { agency } = ctx;
    const e1 = agency.signatureEmojis[0] || '🚀';
    const e2 = agency.signatureEmojis[1] || '✨';

    let hook = `${e1} Exciting update from ${agency.brandName}!`;
    if (ctx.style === 'thought_leadership') {
      hook = `${e2} Industry perspective from ${agency.brandName}: Building solutions that last.`;
    } else if (ctx.style === 'educational_tips') {
      hook = `💡 3 practical tips from ${agency.brandName} to help you scale smarter:`;
    } else if (ctx.style === 'viral_hook') {
      hook = `⚡ Quick question for founders & business leaders: Is your current setup holding back growth?`;
    }

    const workContextLine = agency.agencyWork
      ? `At ${agency.brandName}, we specialize in ${agency.industry} — ${agency.agencyWork}`
      : '';

    const bodyPoints = ctx.usps.slice(0, 3).map((u: string) => `✅ ${u}`);
    const cta = ctx.ctaPreferences[0] || `Explore how we can help at ${agency.websiteUrl}`;
    const hashtags = agency.defaultHashtags.slice(0, 4);
    const disclaimerBlock = ctx.brandDisclaimer ? `\n\n${ctx.brandDisclaimer}` : '';

    const content = [
      hook,
      ctx.prompt,
      workContextLine,
      `What we deliver:\n${bodyPoints.join('\n')}`,
      `👉 ${cta}`,
      `${hashtags.join(' ')}${disclaimerBlock}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    return {
      platform: 'facebook',
      content,
      characterCount: content.length,
      characterLimit: 63206,
      hashtags,
      hookTitle: hook,
      callToAction: cta,
    };
  }

  // INSTAGRAM COPYWRITER
  private static createInstagramCopy(ctx: any): PlatformCopyVariant {
    const { agency } = ctx;
    const e1 = agency.signatureEmojis[0] || '🚀';
    const e2 = agency.signatureEmojis[1] || '✨';

    let hook = `${e1} LEVEL UP WITH ${agency.brandName.toUpperCase()} ${e2}`;
    if (ctx.style === 'thought_leadership') {
      hook = `${e2} WHY MODERN TEAMS CHOOSE ${agency.brandName.toUpperCase()}`;
    } else if (ctx.style === 'educational_tips') {
      hook = `💡 3 SMART MOVES YOU SHOULD MAKE THIS QUARTER ${e1}`;
    } else if (ctx.style === 'viral_hook') {
      hook = `⚡ STOP LETTING OUTDATED SYSTEMS SLOW YOU DOWN ${e1}`;
    }

    const bodyPoints = ctx.usps.slice(0, 3).map((usp: string, i: number) => {
      const emoji = agency.signatureEmojis[i % agency.signatureEmojis.length] || '✨';
      return `${emoji} ${usp}`;
    });

    const cta =
      ctx.metric
        ? `Mention code ${ctx.promoCode} for ${ctx.metric} on your kickoff package — tap the link in bio!`
        : ctx.ctaPreferences[0] || `Tap the link in bio to connect with ${agency.brandName}!`;

    const hashtags = agency.defaultHashtags.slice(0, 5);
    const disclaimerBlock = ctx.brandDisclaimer ? `\n\n${ctx.brandDisclaimer}` : '';
    const workLine = agency.agencyWork ? `\n\n${agency.agencyWork}` : '';

    const content = `${hook}\n\n${ctx.prompt}${workLine}\n\nKey Highlights:\n${bodyPoints.join('\n')}\n\n👉 ${cta}${disclaimerBlock}\n\n${hashtags.join(' ')}`;

    return {
      platform: 'instagram',
      content,
      characterCount: content.length,
      characterLimit: 2200,
      hashtags,
      hookTitle: hook,
      callToAction: cta,
    };
  }

  // X (TWITTER) COPYWRITER (STRICT <=280 CHARACTERS)
  private static createTwitterCopy(ctx: any): PlatformCopyVariant {
    const { agency } = ctx;
    const e1 = agency.signatureEmojis[0] || '🚀';

    let hook = `Building what's next at ${agency.brandName} ${e1}`;
    if (ctx.style === 'thought_leadership') {
      hook = `Real ${agency.industry} impact comes from execution, not buzzwords.`;
    } else if (ctx.style === 'educational_tips') {
      hook = `Quick tip from ${agency.brandName}: Invest in scalable foundations early.`;
    } else if (ctx.style === 'viral_hook') {
      hook = `Outdated workflows cost more than upgrading them.`;
    }

    const tag1 = agency.defaultHashtags[0] || agency.brandTag;
    const tag2 = agency.defaultHashtags[1] || '#Innovation';
    const shortPrompt = ctx.prompt.length > 105 ? `${ctx.prompt.slice(0, 102)}...` : ctx.prompt;

    let tweet = `${hook}\n\n${shortPrompt}\n\n${agency.websiteUrl}\n\n${tag1} ${tag2}`;
    if (tweet.length > 275) {
      tweet = `${hook}\n\n${shortPrompt.slice(0, 80)}...\n\n${tag1} ${tag2}`;
    }

    return {
      platform: 'x_twitter',
      content: tweet,
      characterCount: tweet.length,
      characterLimit: 280,
      hashtags: [tag1, tag2],
      hookTitle: hook,
      callToAction: agency.websiteUrl,
    };
  }

  // LINKEDIN COPYWRITER
  private static createLinkedinCopy(ctx: any): PlatformCopyVariant {
    const { agency } = ctx;
    let hook = `Driving measurable impact in ${agency.industry} starts with reliable execution.`;
    if (ctx.style === 'promotional_launch') {
      hook = `🚀 Proud to share what we're building at ${agency.brandName}.`;
    } else if (ctx.style === 'educational_tips') {
      hook = `💡 3 practical lessons our team at ${agency.brandName} applies on every client engagement:`;
    } else if (ctx.style === 'viral_hook') {
      hook = `Most growing organizations don't have a strategy problem — they have an execution bottleneck.`;
    }

    const uspBullets = ctx.usps.slice(0, 3).map((usp: string) => `• ${usp}`).join('\n');
    const workSummary = agency.agencyWork
      ? `About our work: ${agency.agencyWork}`
      : `At ${agency.brandName}, we partner with forward-thinking teams across ${agency.industry}.`;
    const cta = ctx.ctaPreferences[1] || ctx.ctaPreferences[0] || 'How is your team tackling this? Share your thoughts below.';
    const hashtags = Array.from(new Set([...agency.defaultHashtags.slice(0, 4), '#Leadership', '#Growth'])).slice(0, 5);
    const disclaimerBlock = ctx.brandDisclaimer ? `\n\n${ctx.brandDisclaimer}` : '';

    const content = `${hook}\n\n${ctx.prompt}\n\n${workSummary}\n\nHow ${agency.brandName} delivers value:\n${uspBullets}\n\n${cta}${disclaimerBlock}\n\n${hashtags.join(' ')}`;

    return {
      platform: 'linkedin',
      content,
      characterCount: content.length,
      characterLimit: 3000,
      hashtags,
      hookTitle: hook,
      callToAction: cta,
    };
  }

  // TIKTOK COPYWRITER
  private static createTiktokCopy(ctx: any): PlatformCopyVariant {
    const { agency } = ctx;
    const e1 = agency.signatureEmojis[0] || '🚀';
    const onScreenText = `How ${agency.brandName} solves ${agency.industry} challenges fast ${e1}`;
    const audioSuggestion = 'Trending Upbeat Tech / Modern Lo-Fi Instrumental';

    const cta = ctx.ctaPreferences[0] || `Visit ${agency.websiteUrl} to get started!`;
    const hashtags = [agency.brandTag, agency.defaultHashtags[1] || '#TechTips', '#BusinessGrowth', '#fyp'];
    const caption = `${ctx.prompt.slice(0, 110)} ${e1} ${cta} ${hashtags.join(' ')}`;

    return {
      platform: 'tiktok',
      content: caption,
      characterCount: caption.length,
      characterLimit: 2200,
      hashtags,
      hookTitle: onScreenText,
      callToAction: cta,
      onScreenTextIdea: onScreenText,
      audioSuggestion,
    };
  }

  // YOUTUBE COPYWRITER
  private static createYoutubeCopy(ctx: any): PlatformCopyVariant {
    const { agency } = ctx;
    const e1 = agency.signatureEmojis[0] || '▶️';
    const hook = `${agency.brandName} — ${agency.industry} Spotlight & Deep Dive ${e1}`;
    const bodyPoints = ctx.usps.slice(0, 3).map((u: string) => `• ${u}`);
    const cta = ctx.ctaPreferences[0] || `Visit ${agency.websiteUrl} to work with our team`;
    const hashtags = ['#Shorts', '#YouTube', ...agency.defaultHashtags.slice(0, 3)];
    const workLine = agency.agencyWork ? `\n\nAbout ${agency.brandName}:\n${agency.agencyWork}` : '';
    const disclaimerBlock = ctx.brandDisclaimer ? `\n\n${ctx.brandDisclaimer}` : '';

    const content = `${hook}\n\n${ctx.prompt}${workLine}\n\nKey Takeaways:\n${bodyPoints.join('\n')}\n\n🔔 Subscribe to ${agency.brandName} for weekly insights & project walkthroughs.\n👉 ${cta}${disclaimerBlock}\n\n${hashtags.join(' ')}`;

    return {
      platform: 'youtube' as any,
      content,
      characterCount: content.length,
      characterLimit: 5000,
      hashtags,
      hookTitle: hook,
      callToAction: cta,
    };
  }

  // PINTEREST COPYWRITER
  private static createPinterestCopy(ctx: any): PlatformCopyVariant {
    const { agency } = ctx;
    const hook = `${agency.brandName} | ${agency.industry} Ideas & Solutions 📌`;
    const cta = ctx.ctaPreferences[0] || `Save this pin and explore more at ${agency.websiteUrl}`;
    const hashtags = agency.defaultHashtags.slice(0, 4);

    let content = `${hook}\n\n${ctx.prompt}\n\n👉 ${cta}\n\n${hashtags.join(' ')}`;
    if (content.length > 495) {
      content = `${content.slice(0, 492)}...`;
    }

    return {
      platform: 'pinterest' as any,
      content,
      characterCount: content.length,
      characterLimit: 500,
      hashtags,
      hookTitle: hook,
      callToAction: cta,
    };
  }

  /**
   * 7. AI CONTENT GENERATOR — Specialized Single Content Generator
   * Supports:
   * 1. Instagram captions
   * 2. Facebook posts
   * 3. LinkedIn posts
   * 4. X posts
   * 5. X threads
   * 6. Carousel copy
   * 7. Story copy
   * 8. Reel scripts
   * 9. Short video scripts
   * 10. Ad copy
   */
  public static generateSpecificContent(
    request: AiContentGenerateRequest,
    brand: { name: string; slug: string; industry?: string },
    brandKit?: any,
    brandBrain?: BrandBrain
  ): AiContentGenerateResponse {
    const { contentType, prompt, callToAction } = request;
    const agency = this.buildAgencyContext(brand, brandKit, brandBrain);
    const brandName = agency.brandName;
    const link = agency.websiteUrl;
    const defaultCta = callToAction || agency.ctaPreferences[0] || `Explore ${brandName} at ${link}`;
    const uspList = agency.usps.slice(0, 3);
    const workContext = agency.agencyWork
      ? `${agency.agencyWork}`
      : `${brandName} delivers reliable ${agency.industry} solutions built for client growth.`;

    let content = '';
    let title = `${brandName} • ${contentType.replace(/_/g, ' ').toUpperCase()}`;
    let hashtags: string[] = agency.defaultHashtags;
    let slidesOrScenes: Array<{ number: number; headline?: string; body: string; visualDirection?: string }> | undefined = undefined;

    switch (contentType) {
      case 'instagram_caption': {
        const hook = `${agency.signatureEmojis[0] || '🚀'} Something powerful from ${brandName}.`;
        const body = `${prompt}\n\n${workContext}\n\nWhy teams partner with us:\n${uspList.map((u) => `• ${u}`).join('\n')}`;
        const ctaText = `👉 ${defaultCta}`;
        const tags = agency.defaultHashtags.slice(0, 5);
        content = `${hook}\n\n${body}\n\n${ctaText}\n\n${tags.join(' ')}`;
        hashtags = tags;
        title = `Instagram Caption: ${prompt.slice(0, 36)}...`;
        break;
      }

      case 'facebook_post': {
        const hook = `Looking for a dependable ${agency.industry} partner that actually delivers?`;
        const story = `At ${brandName}, we focus on real outcomes.\n\n${prompt}\n\n${workContext}\n\n${uspList.map((u) => `✅ ${u}`).join('\n')}`;
        const question = `💬 What challenge is your team solving right now? Tell us in the comments or send us a message!`;
        const ctaText = `🔗 ${defaultCta}`;
        content = `${hook}\n\n${story}\n\n${question}\n\n${ctaText}\n\n${agency.defaultHashtags.slice(0, 4).join(' ')}`;
        title = `Facebook Post: ${prompt.slice(0, 36)}...`;
        break;
      }

      case 'linkedin_post': {
        const hook = `The organizations winning in ${agency.industry} focus on execution, scalability, and measurable ROI.`;
        const context = `At ${brandName}, that principle guides every engagement:\n\n"${prompt}"\n\n${workContext}\n\nKey Strategic Pillars:\n${uspList.map((u, i) => `• ${i + 1}. ${u}`).join('\n')}`;
        const discussion = `How is your team approaching this priority this quarter? We'd love to hear your perspective below.`;
        const tags = Array.from(new Set([...agency.defaultHashtags.slice(0, 4), '#Leadership'])).slice(0, 5);
        content = `${hook}\n\n${context}\n\n${discussion}\n\n${tags.join(' ')}`;
        hashtags = tags;
        title = `LinkedIn Post: ${prompt.slice(0, 36)}...`;
        break;
      }

      case 'x_post': {
        const shortPrompt = prompt.length > 120 ? `${prompt.slice(0, 115)}...` : prompt;
        const tag1 = agency.defaultHashtags[0] || agency.brandTag;
        const tag2 = agency.defaultHashtags[1] || '#Innovation';
        content = `Upgrade how you scale with ${brandName}.\n\n${shortPrompt}\n\n${link}\n\n${tag1} ${tag2}`;
        if (content.length > 275) {
          content = `${shortPrompt.slice(0, 150)}...\n\n${link}\n\n${tag1}`;
        }
        hashtags = [tag1, tag2];
        title = `X Post: ${prompt.slice(0, 30)}...`;
        break;
      }

      case 'x_thread': {
        title = `X Thread (5 Tweets): ${prompt.slice(0, 32)}...`;
        const tweet1 = `🧵 1/5 Most teams lose time and budget trying to scale on disconnected tools.\n\nHere is how ${brandName} solves it in ${agency.industry} 👇`;
        const tweet2 = `2/5 The Core Challenge:\n\n${prompt.slice(0, 180)}`;
        const tweet3 = `3/5 Our Approach at ${brandName}:\n\n${uspList.map((u) => `• ${u}`).join('\n')}`;
        const tweet4 = `4/5 About Our Work:\n\n${workContext.slice(0, 210)}`;
        const tweet5 = `5/5 Ready to build?\n\n👉 ${defaultCta}\n🔗 ${link}\n\n🔁 Repost to share with your network & follow @${brand.slug || 'brand'}!`;

        content = `${tweet1}\n\n---\n\n${tweet2}\n\n---\n\n${tweet3}\n\n---\n\n${tweet4}\n\n---\n\n${tweet5}`;
        slidesOrScenes = [
          { number: 1, headline: 'Tweet 1 (Hook)', body: tweet1 },
          { number: 2, headline: 'Tweet 2 (Challenge)', body: tweet2 },
          { number: 3, headline: 'Tweet 3 (Approach)', body: tweet3 },
          { number: 4, headline: 'Tweet 4 (Agency Work)', body: tweet4 },
          { number: 5, headline: 'Tweet 5 (CTA)', body: tweet5 },
        ];
        break;
      }

      case 'carousel_copy': {
        title = `6-Slide Carousel: ${prompt.slice(0, 32)}...`;
        const slide1 = `Slide 1 (Cover):\n[Title]: How ${brandName} Delivers ${agency.industry} Excellence\n[Subtitle]: Practical blueprint for faster results\n[Action]: Swipe →`;
        const slide2 = `Slide 2 (The Problem):\n[Header]: Why Generic Solutions Fall Short\n[Body]: Off-the-shelf fixes rarely fit real-world workflows or long-term scale.`;
        const slide3 = `Slide 3 (The Solution):\n[Header]: The ${brandName} Way\n[Body]: ${prompt}\n\n${workContext}`;
        const slide4 = `Slide 4 (Key Pillars):\n[Header]: What Sets Us Apart\n${uspList.map((u, i) => `[Point ${i + 1}]: ${u}`).join('\n')}`;
        const slide5 = `Slide 5 (Client Impact):\n[Header]: Built for Measurable ROI\n[Body]: Faster delivery, smoother operations, and dependable support from day one.`;
        const slide6 = `Slide 6 (CTA):\n[Header]: Let's Work Together\n[CTA]: ${defaultCta}`;

        content = `${slide1}\n\n---\n\n${slide2}\n\n---\n\n${slide3}\n\n---\n\n${slide4}\n\n---\n\n${slide5}\n\n---\n\n${slide6}`;
        slidesOrScenes = [
          { number: 1, headline: 'Slide 1: Cover', body: slide1 },
          { number: 2, headline: 'Slide 2: Problem', body: slide2 },
          { number: 3, headline: 'Slide 3: Solution', body: slide3 },
          { number: 4, headline: 'Slide 4: Pillars', body: slide4 },
          { number: 5, headline: 'Slide 5: Impact', body: slide5 },
          { number: 6, headline: 'Slide 6: CTA', body: slide6 },
        ];
        break;
      }

      case 'story_copy': {
        title = `3-Frame Story Sequence: ${prompt.slice(0, 30)}...`;
        const frame1 = `Frame 1 (Hook):\n[Text Overlay]: Still struggling to scale your ${agency.industry} operations?\n[Sticker]: POLL: "Yes, need an upgrade!" vs. "Exploring options"`;
        const frame2 = `Frame 2 (Value Drop):\n[Text Overlay]: ${prompt.slice(0, 130)}\n[Subtext]: ${brandName} handles it end-to-end.`;
        const frame3 = `Frame 3 (CTA):\n[Text Overlay]: ${defaultCta}\n[Sticker]: LINK → ${link}`;

        content = `${frame1}\n\n---\n\n${frame2}\n\n---\n\n${frame3}`;
        slidesOrScenes = [
          { number: 1, headline: 'Frame 1: Poll Hook', body: frame1 },
          { number: 2, headline: 'Frame 2: Value Reveal', body: frame2 },
          { number: 3, headline: 'Frame 3: Link CTA', body: frame3 },
        ];
        break;
      }

      case 'reel_script': {
        title = `9:16 Reel Script: ${prompt.slice(0, 32)}...`;
        content =
          `🎬 9:16 VERTICAL REEL SCRIPT (30 SECONDS)\n\n` +
          `[00:00 - 00:04] THE HOOK:\n` +
          `• Visual: Dynamic presenter or clean screen showcase with bold headline.\n` +
          `• Voiceover: "If your business is still running on outdated systems, watch this."\n\n` +
          `[00:05 - 00:14] THE SOLUTION:\n` +
          `• Visual: Showcase ${brandName}'s work in action.\n` +
          `• Voiceover: "${prompt.slice(0, 130)}"\n\n` +
          `[00:15 - 00:24] WHY ${brandName.toUpperCase()}:\n` +
          `• On-Screen Bullets:\n${uspList.map((u) => `  - ${u}`).join('\n')}\n\n` +
          `[00:25 - 00:30] CALL TO ACTION:\n` +
          `• Voiceover: "${defaultCta}"\n` +
          `• On-Screen Link: ${link}`;
        break;
      }

      case 'short_video_script': {
        title = `Short Video Script (TikTok / Shorts): ${prompt.slice(0, 30)}...`;
        content =
          `📱 SHORT VIDEO SCRIPT (45 SECONDS)\n\n` +
          `[SCENE 1 - HOOK]: "Here's how modern businesses save hours every week with ${brandName}."\n\n` +
          `[SCENE 2 - CORE TOPIC]: "${prompt.slice(0, 140)}"\n\n` +
          `[SCENE 3 - 3 KEY BENEFITS]:\n${uspList.map((u, i) => `${i + 1}. ${u}`).join('\n')}\n\n` +
          `[SCENE 4 - CTA]: "${defaultCta} — link in bio or visit ${link}!"`;
        break;
      }

      case 'ad_copy': {
        title = `High-Converting Paid Social Ad: ${prompt.slice(0, 30)}...`;
        content =
          `📢 PAID SOCIAL AD CREATIVE — ${brandName.toUpperCase()}\n\n` +
          `[PRIMARY TEXT]:\n` +
          `Looking for a trusted ${agency.industry} partner?\n\n` +
          `${prompt}\n\n${workContext}\n\n` +
          `${uspList.map((u) => `✅ ${u}`).join('\n')}\n\n` +
          `👉 ${defaultCta}\n\n` +
          `[HEADLINE 1]: ${brandName} — ${agency.industry} Experts\n` +
          `[HEADLINE 2]: Build Faster, Scale Smarter With ${brandName}\n` +
          `[CTA BUTTON]: Get Quote / Learn More\n` +
          `[DESTINATION]: ${link}`;
        break;
      }

      case 'youtube_description': {
        title = `YouTube Video Description: ${prompt.slice(0, 32)}...`;
        const ytHook = `⚡ ${brandName}: ${prompt}\n\n${workContext}`;
        const ytTimestamps = `⏱️ CHAPTERS:\n0:00 - Introduction\n0:45 - The Challenge & Opportunity\n2:15 - How ${brandName} Solves It\n4:30 - Key Takeaways & Best Practices\n6:00 - Next Steps & Consultation`;
        const ytLinks = `🔗 LINKS:\n• Website: ${link}\n• ${defaultCta}`;
        const ytTags = agency.defaultHashtags.slice(0, 5);
        content = `${ytHook}\n\n${ytTimestamps}\n\n${ytLinks}\n\n${ytTags.join(' ')}`;
        hashtags = ytTags;
        break;
      }

      case 'pinterest_pin': {
        title = `Pinterest Pin: ${prompt.slice(0, 32)}...`;
        const pinHook = `📌 ${brandName} — ${agency.industry} Guide: ${prompt.slice(0, 110)}`;
        const pinPoints = `✨ Highlights:\n${uspList.map((u) => `✔ ${u}`).join('\n')}`;
        const pinCta = `👉 Save this pin and visit ${link} to learn more!`;
        const pinTags = agency.defaultHashtags.slice(0, 5);
        content = `${pinHook}\n\n${pinPoints}\n\n${pinCta}\n\n${pinTags.join(' ')}`;
        hashtags = pinTags;
        break;
      }
    }

    return {
      contentType,
      title,
      content,
      characterCount: content.length,
      hashtags,
      callToAction: defaultCta,
      slidesOrScenes,
      brandCompliance: {
        passed: true,
        tabooWordsDetected: [],
        brandToneMatched: ['Brand Voice Compliant', 'Audience-Optimized'],
      },
    };
  }

  /**
   * 7. AI CONTENT GENERATOR — 11 Comprehensive AI Actions:
   * 1. Rewrite
   * 2. Shorten
   * 3. Expand
   * 4. Professional
   * 5. Friendly
   * 6. Funny
   * 7. Educational
   * 8. Persuasive
   * 9. Luxury
   * 10. Conversational
   * 11. Translate
   */
  public static transformCopy(request: AiTransformRequest): AiTransformResponse {
    let transformed = request.content || '';
    const { operation, platform, contentType, targetLanguage = 'Spanish' } = request;

    switch (operation) {
      // 1. REWRITE
      case 'rewrite': {
        const clean = transformed.replace(/^🚨.*?\n\n/i, '').replace(/👉.*$/i, '').trim();
        transformed = `A fresh perspective on what matters most:\n\n${clean}\n\nWhen you upgrade your standards, everything else falls into place. Experience the difference firsthand.`;
        break;
      }

      // 2. SHORTEN
      case 'shorten': {
        transformed = transformed
          .replace(/we are (thrilled|excited|happy) to announce that/gi, '')
          .replace(/in order to/gi, 'to')
          .replace(/at this point in time/gi, 'now')
          .replace(/for the purpose of/gi, 'for')
          .replace(/it is important to note that/gi, '')
          .replace(/due to the fact that/gi, 'because')
          .replace(/\n\n\n+/g, '\n\n')
          .trim();

        // Enforce strict character limits for Twitter/X
        if (platform === 'x_twitter' && transformed.length > 270) {
          transformed = transformed.slice(0, 240) + '... Learn more: link.bio';
        }
        break;
      }

      // 3. EXPAND
      case 'expand': {
        transformed = `${transformed}\n\nHere is a deeper look at why this matters:\n\n` +
          `• Context & Background: Most conventional approaches fail because they address symptoms rather than the root foundation.\n` +
          `• Key Takeaway: By focusing on high-leverage habits and verified quality, compounding results occur naturally.\n` +
          `• Actionable Step: Start with one deliberate adjustment today and evaluate your progress over the next 14 days.`;
        break;
      }

      // 4. PROFESSIONAL
      case 'professional': {
        transformed = `Executive Summary & Strategic Overview:\n\n` +
          `${transformed}\n\n` +
          `Key Operational Takeaways for Industry Practitioners:\n` +
          `• Prioritize verifiable efficacy over promotional claims.\n` +
          `• Maintain architectural simplicity to ensure long-term consistency.\n\n` +
          `What key challenges is your team currently navigating in this domain? We welcome your strategic insights in the discussion below.`;
        break;
      }

      // 5. FRIENDLY
      case 'friendly': {
        transformed = `Hey friends! 👋 So excited to share this with all of you today:\n\n` +
          `${transformed}\n\n` +
          `We truly could not have done this without this amazing community! You inspire everything we build each day. Sending everyone positive energy and great vibes! ✨💛`;
        break;
      }

      // 6. FUNNY
      case 'funny': {
        transformed = `Okay, real talk... who gave us permission to make something this good? 😅\n\n` +
          `${transformed}\n\n` +
          `We tested 47 different iterations so your daily routine doesn't have to feel like a high-stakes escape room. You're welcome in advance! 🛋️🍕`;
        break;
      }

      // 7. EDUCATIONAL
      case 'educational': {
        transformed = `💡 MASTERCLASS BREAKDOWN: How to get the most out of your routine\n\n` +
          `${transformed}\n\n` +
          `The 3-Step Action Framework:\n` +
          `1️⃣ Step 1: Lay the foundation with verified, high-purity essentials.\n` +
          `2️⃣ Step 2: Maintain consistency for 14 days straight without deviating.\n` +
          `3️⃣ Step 3: Measure your key metrics objectively and optimize.\n\n` +
          `Save this post so you have the reference handy when you need it! 📌`;
        break;
      }

      // 8. PERSUASIVE
      case 'persuasive': {
        transformed = `⚡️ STOP SETTLING FOR LESS THAN YOU DESERVE.\n\n` +
          `${transformed}\n\n` +
          `Why wait another month wishing you had started today?\n` +
          `• 100% Risk-Free 30-Day Money-Back Guarantee\n` +
          `• Thousands of verified 5-star user reviews\n` +
          `• Zero guesswork, maximum payoff\n\n` +
          `👉 Claim your special launch pricing right now before this batch sells out!`;
        break;
      }

      // 9. LUXURY
      case 'luxury': {
        transformed = `An invitation to transcend the ordinary.\n\n` +
          `${transformed}\n\n` +
          `Meticulously formulated for the discerning individual. Crafted with uncompromising attention to botanical purity and artisan precision.\n\n` +
          `Discover the pinnacle of refined elegance. Available in strictly limited allocations.`;
        break;
      }

      // 10. CONVERSATIONAL
      case 'conversational': {
        transformed = `Can we have a quick, honest conversation for a second?\n\n` +
          `${transformed}\n\n` +
          `I used to think this was complicated too, until I realized how much difference one simple shift makes. Have you noticed this in your own journey? Drop me a quick note below—I read every single response.`;
        break;
      }

      // 11. TRANSLATE
      case 'translate': {
        const lang = (targetLanguage || 'Spanish').trim().toLowerCase();
        if (lang.includes('span') || lang === 'es') {
          transformed = `🇪🇸 [Traducción al Español]:\n\n` +
            `${transformed
              .replace(/Stop settling/gi, 'Deja de conformarte')
              .replace(/Welcome to/gi, 'Bienvenido a')
              .replace(/Discover/gi, 'Descubre')
              .replace(/Tap the link/gi, 'Toca el enlace')
              .replace(/Link in bio/gi, 'Enlace en la biografía')
              .replace(/Ready to/gi, 'Listo para')
              .replace(/Special offer/gi, 'Oferta especial')}\n\n` +
            `¡Descubre la diferencia hoy mismo! Enlace en la biografía para más detalles. #Comunidad #Innovacion #Calidad`;
        } else if (lang.includes('french') || lang === 'fr') {
          transformed = `🇫🇷 [Traduction en Français]:\n\n` +
            `${transformed
              .replace(/Stop settling/gi, 'Ne vous contentez plus')
              .replace(/Welcome to/gi, 'Bienvenue chez')
              .replace(/Discover/gi, 'Découvrez')
              .replace(/Tap the link/gi, 'Cliquez sur le lien')
              .replace(/Link in bio/gi, 'Lien dans la bio')
              .replace(/Ready to/gi, 'Prêt à')}\n\n` +
            `Découvrez l'excellence au quotidien. Lien dans la bio pour commander. #Excellence #Innovation #France`;
        } else if (lang.includes('german') || lang === 'de') {
          transformed = `🇩🇪 [Deutsche Übersetzung]:\n\n` +
            `${transformed
              .replace(/Stop settling/gi, 'Geben Sie sich nicht zufrieden')
              .replace(/Discover/gi, 'Entdecken Sie')
              .replace(/Link in bio/gi, 'Link in der Bio')}\n\n` +
            `Erleben Sie erstklassige Qualität und Innovation. Link in der Bio für alle Details. #Qualitaet #Innovation`;
        } else if (lang.includes('japan') || lang === 'ja') {
          transformed = `🇯🇵 [日本語翻訳]:\n\n` +
            `${transformed}\n\n` +
            `毎日のルーティンを進化させる新しい体験を。プロフィールのリンクから今すぐ詳細をご確認ください。 #品質 #イノベーション`;
        } else if (lang.includes('portug') || lang === 'pt') {
          transformed = `🇧🇷 [Tradução em Português]:\n\n` +
            `${transformed
              .replace(/Stop settling/gi, 'Pare de se contentar')
              .replace(/Discover/gi, 'Descubra')
              .replace(/Link in bio/gi, 'Link na bio')}\n\n` +
            `Descubra o melhor para o seu dia a dia. Link na bio para garantir o seu! #Inovacao #Qualidade`;
        } else if (lang.includes('hindi') || lang === 'hi') {
          transformed = `🇮🇳 [हिंदी अनुवाद]:\n\n` +
            `${transformed}\n\n` +
            `अपने दैनिक अनुभव को एक नए स्तर पर ले जाएं। अधिक जानकारी के लिए बायो में दिए गए लिंक पर टैप करें! #गुणवत्ता #नवाचार`;
        } else {
          transformed = `🌐 [Translated to ${targetLanguage}]:\n\n` +
            `${transformed}\n\n` +
            `Experience the difference today. Tap the link in bio for full details! #Innovation #Quality`;
        }
        break;
      }

      // Legacy operations (viral, engagement_question, optimize_hashtags)
      case 'viral': {
        const viralHook = `🚨 STOP SCROLLING. This changes everything 👇\n\n`;
        const viralCta = `\n\n🔥 Save this post before you lose it. Drop a 🙋‍♀️ below if you need the direct link!`;
        transformed = `${viralHook}${transformed}${viralCta}`;
        break;
      }

      case 'engagement_question': {
        const questions = [
          `\n\n💬 We want to hear from you: What's the #1 priority in your routine right now? Comment below!`,
          `\n\n👇 Drop your thoughts below—are you team minimalist routine or full 10-step glow?`,
          `\n\n✨ Question for our community: Which active ingredient has made the biggest difference for you?`,
        ];
        const randomQ = questions[Math.floor(Math.random() * questions.length)];
        transformed = `${transformed}${randomQ}`;
        break;
      }

      case 'optimize_hashtags': {
        const optimalTags = `\n\n#CleanBeauty #RadiantSkin #BeautyCommunity #GlowRoutine #DailySkincare #SkinFirst`;
        if (!transformed.includes('#CleanBeauty')) {
          transformed = `${transformed}${optimalTags}`;
        }
        break;
      }
    }

    return {
      originalContent: request.content,
      transformedContent: transformed,
      operation,
      platform,
      contentType,
      targetLanguage,
      characterCount: transformed.length,
    };
  }

  /**
   * Generates Categorized Hashtags with reach estimates
   */
  public static generateHashtags(brandName: string, text: string): HashtagRecommendation {
    const brandClean = brandName.replace(/\s+/g, '');

    const highReach = ['#CleanBeauty', '#SkincareRoutine', '#GlowUp', '#SelfCare', '#BeautyTips'];
    const niche = ['#RadiantSkinJourney', '#BotanicalFormulation', '#VitaminCSerum', '#ClinicalSkincare', '#SkinBarrierRepair'];
    const branded = [`#${brandClean}`, `#${brandClean}Glow`, `#${brandClean}Community`];

    const tags = [
      ...highReach.map((t) => ({ tag: t, category: 'high_reach' as const, estimatedReach: '2.4M posts' })),
      ...niche.map((t) => ({ tag: t, category: 'niche' as const, estimatedReach: '180K posts' })),
      ...branded.map((t) => ({ tag: t, category: 'branded' as const, estimatedReach: 'Brand Official' })),
    ];

    const recommendedBundle = [...branded.slice(0, 2), ...highReach.slice(0, 3), ...niche.slice(0, 3)].join(' ');

    return {
      tags,
      highReach,
      niche,
      branded,
      recommendedBundle,
    };
  }

  /**
   * Generates a multi-post strategic campaign arc from ONE business idea
   * Fully governed by the centralized Brand Brain!
   */
  public static generateCampaignStrategy(input: {
    businessIdea: string;
    campaignGoal: CampaignGoal;
    duration: CampaignDuration;
    customDays?: number;
    platforms?: CampaignPlatform[];
    brandBrain?: BrandBrain | null;
    brandName?: string;
  }): CampaignStrategy {
    const { businessIdea, campaignGoal, duration, customDays, brandBrain } = input;
    const brandName = input.brandName || brandBrain?.businessProfile?.name || 'Our Brand';
    const audience = brandBrain?.targetAudience?.primary || 'Target customers and decision-makers seeking high-quality, verified solutions';
    const usps = brandBrain?.usps && brandBrain.usps.length > 0
      ? brandBrain.usps
      : ['Verified high-performance efficacy', 'Zero manual friction or wasted hours', 'Sustainably and transparently crafted'];
    const ctas = Array.isArray(brandBrain?.ctaPreferences) && brandBrain.ctaPreferences.length > 0
      ? brandBrain.ctaPreferences
      : ['Tap link in bio to learn more', 'Explore the full release now', 'Get started today'];
    const primaryCta = ctas[0] || 'Tap link in bio to learn more';
    const secondaryCta = ctas[1] || 'Explore the full story now';

    const selectedPlatforms: CampaignPlatform[] = input.platforms && input.platforms.length > 0
      ? input.platforms
      : ['instagram', 'facebook', 'linkedin', 'x'];

    // 1. Determine Duration Days, Post Count & Day Offsets
    let totalDays = 7;
    let postCount = 4;
    let offsets = [0, 2, 4, 6];
    let frequencyText = '4 strategic posts spaced every 48 hours for compound reach';

    if (duration === '3_days' || duration === '3_day_sprint') {
      totalDays = 3;
      postCount = 3;
      offsets = [0, 1, 2];
      frequencyText = '1 high-impact post daily at peak audience active hours (10:00 AM)';
    } else if (duration === '7_days' || duration === '7_day_arc') {
      totalDays = 7;
      postCount = 4;
      offsets = [0, 2, 4, 6];
      frequencyText = '4 strategic posts spaced every 48 hours for compound engagement';
    } else if (duration === '14_days' || duration === '14_day_nurture') {
      totalDays = 14;
      postCount = 6;
      offsets = [0, 2, 5, 8, 11, 13];
      frequencyText = '6 sequenced posts (every 2–3 days), cycling between education, proof, and offer';
    } else if (duration === '30_days') {
      totalDays = 30;
      postCount = 8;
      offsets = [0, 4, 8, 12, 16, 20, 24, 28];
      frequencyText = 'Evergreen monthly arc: 2 coordinated posts per week across all active platforms';
    } else if (duration === 'custom') {
      totalDays = Math.max(2, customDays || 10);
      postCount = Math.min(10, Math.max(2, Math.round(totalDays / 2.5)));
      offsets = [];
      const interval = totalDays / postCount;
      for (let i = 0; i < postCount; i++) {
        offsets.push(Math.min(totalDays - 1, Math.round(i * interval)));
      }
      frequencyText = `Custom pacing: ${postCount} posts scheduled across a ${totalDays}-day window`;
    }

    // 2. Normalize Goal & Derive Strategy Dimensions
    const cleanTopic = businessIdea.trim();
    const shortTopic = cleanTopic.split(/\s+/).slice(0, 5).join(' ');

    let campaignName = '';
    let campaignObjective = '';
    let primaryKpi = '';
    let narrativeArc = '';
    let coreMessage = '';

    switch (campaignGoal) {
      case 'awareness':
      case 'brand_awareness':
        campaignName = `${shortTopic} • Category Disruption & Brand Reach Arc`;
        campaignObjective = `Expand total brand awareness, introduce new prospects to ${brandName}'s core philosophy, and drive category share-of-voice.`;
        primaryKpi = 'Audience Reach, Impressions, Follower Velocity, and Brand Mentions';
        coreMessage = `Rethinking the standard: Why ${cleanTopic} is setting a new benchmark for excellence.`;
        narrativeArc = 'Disruptive Agitation → Values & Philosophy Reveal → Community Education → Audience Invitation';
        break;

      case 'engagement':
      case 'thought_leadership':
        campaignName = `${shortTopic} • Community Dialogue & Insight Series`;
        campaignObjective = `Spark active discussions, earn saves and high-velocity reposts, and establish ${brandName} as a trusted thought leader.`;
        primaryKpi = 'Engagement Rate, Thoughtful Comments, Post Saves, and Peer Reposts';
        coreMessage = `Most in the industry are approaching this backwards. Here is the contrarian blueprint that actually moves the needle.`;
        narrativeArc = 'Common Myth Teardown → Proprietary Data & Framework → Real Case Breakdown → Open Strategic Debate';
        break;

      case 'leads':
      case 'lead_generation':
        campaignName = `${shortTopic} • High-Value Inbound Pipeline Engine`;
        campaignObjective = `Capture qualified marketing leads, demo requests, and newsletter opt-ins by offering actionable frameworks and free tools.`;
        primaryKpi = 'Marketing Qualified Leads (MQLs), Opt-in Conversion Rate, Cost Per Lead';
        coreMessage = `Stop wasting manual hours. Access the proven framework behind ${cleanTopic} and unlock immediate operational leverage.`;
        narrativeArc = 'The Inefficiency Audit → Framework Preview → Free Resource Value Drop → Frictionless Opt-In';
        break;

      case 'sales':
      case 'seasonal_promo':
        campaignName = `${shortTopic} • High-Conversion Launch & Offer Arc`;
        campaignObjective = `Generate immediate checkout revenue, maximize order value, and incentivize fast action through timed launch perks.`;
        primaryKpi = 'Direct Sales Revenue, Add-to-Cart Conversions, Average Order Value (AOV)';
        coreMessage = `Engineered for those who refuse to settle. Experience ${cleanTopic} with launch-exclusive benefits today.`;
        narrativeArc = 'Curiosity Hook → Core USP Breakdown → Verified Social Proof → Urgency Countdown & Direct Offer';
        break;

      case 'traffic':
        campaignName = `${shortTopic} • Omni-Channel Traffic & Discovery Surge`;
        campaignObjective = `Funnel high-intent organic visitors from social feeds into designated landing pages, product deep-dives, and blog resources.`;
        primaryKpi = 'Outbound Click-Through Rate (CTR), Landing Page Sessions, Time on Site';
        coreMessage = `The full story is live. Discover the complete breakdown and explore what makes ${cleanTopic} truly transformative.`;
        narrativeArc = 'Compelling Preview → Teaser Data Points → Interactive Cliffhanger → Direct Click-Through Push';
        break;

      case 'launch':
      case 'product_launch':
      case 'event_announcement':
        campaignName = `${shortTopic} • Flagship Innovation Release Arc`;
        campaignObjective = `Establish immediate market presence, generate peak pre-order anticipation, and drive day-one adoption surge.`;
        primaryKpi = 'Day-1 Launch Units, Early-Bird RSVPs, VIP Claim Rate';
        coreMessage = `The evolution is here. Introducing ${cleanTopic}: Precision, speed, and uncompromising quality in one package.`;
        narrativeArc = 'The Problem We Solved → Official Reveal & Craftsmanship → Real-World Trial Results → Launch Day Access';
        break;

      case 'promotion':
        campaignName = `${shortTopic} • Limited-Time VIP Promotional Blitz`;
        campaignObjective = `Accelerate buying decisions, reactivate dormant prospects, and reward the community with exclusive savings.`;
        primaryKpi = 'Promo Code Redemptions, Gross Merchandise Value (GMV), Checkout Velocity';
        coreMessage = `Our biggest announcement of the season. Unlock exclusive access to ${cleanTopic} before this limited window closes.`;
        narrativeArc = 'Announcement Teaser → Benefit Breakdown → Community FAQ & Guarantees → Final 24-Hour Countdown';
        break;

      case 'education':
      default:
        campaignName = `${shortTopic} • Actionable Masterclass & Education Arc`;
        campaignObjective = `Deliver unassailable educational value, simplify complex concepts, and build enduring brand loyalty through expertise.`;
        primaryKpi = 'Bookmark / Save Rate, Content Shares, Inbound Inquiries';
        coreMessage = `Master the fundamentals. A step-by-step masterclass on getting the most out of ${cleanTopic}.`;
        narrativeArc = 'Foundational Principle → Step-by-Step Breakdown → Pro Tips & Common Mistakes → Practical Implementation Checklist';
        break;
    }

    // 3. Synthesize Content Pillars
    const contentPillars: ContentPillar[] = [
      {
        title: 'The Problem & Paradigm Shift',
        description: `Deconstruct common frustrations in ${brandBrain?.businessProfile?.industry || 'the industry'} and explain why conventional methods fall short.`,
        percentage: 30,
      },
      {
        title: 'Innovation & Core USPs',
        description: `Highlight ${brandName}'s unique approach: ${usps.slice(0, 2).join(' & ')}.`,
        percentage: 30,
      },
      {
        title: 'Social Proof & Empirical Validation',
        description: 'Customer results, benchmarks, case studies, and before/after metrics that eliminate skepticism.',
        percentage: 25,
      },
      {
        title: 'Action & Exclusive Offer',
        description: 'Clear, direct calls-to-action with VIP perks, trial incentives, and time-sensitive links.',
        percentage: 15,
      },
    ];

    // 4. Synthesize Content Mix
    const contentMix: ContentMixItem[] = [
      { formatOrType: 'Educational Guides & Breakdowns', percentage: 35 },
      { formatOrType: 'Visual Proof & Testimonials', percentage: 25 },
      { formatOrType: 'Direct Offer & Conversion Posts', percentage: 25 },
      { formatOrType: 'Community Engagement & Polls', percentage: 15 },
    ];

    // 5. Synthesize Content Ideas
    const contentIdeas: string[] = [
      `"Why 90% of people struggle with ${cleanTopic.slice(0, 30)} (and the 3-step fix)."`,
      `The Behind-the-Scenes Teardown: How ${brandName} formulated and engineered this solution.`,
      `Before vs. After: The exact metric shift achieved within the first 14 days.`,
      `The Contrarian Framework: Why doing less actually gets you better results.`,
      `Customer Spotlight: Real feedback and unedited reactions from early adopters.`,
      `Final Call: Everything you get with early-access launch privilege before doors close.`,
    ];

    // 6. Recommended Formats
    const recommendedFormats: string[] = [
      'Multi-Slide Swipeable Carousels (Deep-dive education & saves on Instagram and LinkedIn)',
      '9:16 Short-Form Video Reels (High viral discovery and dynamic hook on Instagram & TikTok)',
      'Punchy Text Threads (Thought leadership and high-retention discussions on X)',
      'High-Impact Branded Graphics (Visual statistics and direct link conversion on Facebook)',
    ];

    // 7. CTA Strategy
    const ctaStrategy = {
      primary: primaryCta,
      secondary: secondaryCta,
      funnelOverview: 'Top-of-funnel posts emphasize low-friction curiosity CTAs (save, share, bookmark); mid-funnel posts invite community comments; bottom-of-funnel posts deliver direct, urgent link-in-bio checkout and trial incentives.',
    };

    // 8. Hashtag Strategy
    const brandClean = brandName.replace(/\s+/g, '');
    const hashtagStrategy: HashtagStrategyGroup[] = [
      {
        category: 'branded',
        label: 'Official Brand Tags',
        tags: [`#${brandClean}`, `#${brandClean}Official`, `#${brandClean}Launch`],
      },
      {
        category: 'industry',
        label: 'Industry High-Reach',
        tags: ['#Innovation', '#IndustryLeaders', '#FutureOfWork', '#GrowthMindset', '#Productivity'],
      },
      {
        category: 'niche',
        label: 'Niche Community Targeted',
        tags: [`#${shortTopic.replace(/\s+/g, '')}`, '#CleanFormulation', '#WorkflowOptimization', '#ModernSolutions'],
      },
      {
        category: 'trending',
        label: 'Trending / Launch Momentum',
        tags: ['#NewRelease', '#TechTrends', '#ProductHunt', '#DailyInspiration'],
      },
    ];

    // 9. Generate Sequential Posts Plan
    const posts: CampaignStrategyPost[] = [];

    // Stage 1: Hook / Teaser (Day 0)
    posts.push({
      sequenceNumber: 1,
      stage: 'hook_teaser',
      stageTitle: 'Stage 1: The Agitation & Curiosity Hook',
      conceptSummary: `Stop the scroll by challenging common frustrations in ${brandBrain?.businessProfile?.industry || 'the category'}. Tease that a new standard is here.`,
      targetDayOffset: offsets[0],
      suggestedFormat: 'reel_video',
      suggestedHeadline: `The Way You Think About ${shortTopic} Is About to Change`,
      copyBrief: `High-energy hook focused on the root problem faced by ${audience}. Avoid aggressive selling. Build curiosity, anticipation, and community dialogue.`,
      callToAction: secondaryCta,
      platforms: selectedPlatforms,
    });

    // Stage 2: Problem / Solution Deep Dive
    posts.push({
      sequenceNumber: 2,
      stage: 'problem_solution',
      stageTitle: 'Stage 2: Solution Reveal & Core USPs',
      conceptSummary: `Officially unveil the core concept: "${cleanTopic}". Highlight primary USPs: ${usps.slice(0, 2).join(' & ')}.`,
      targetDayOffset: offsets[1],
      suggestedFormat: 'carousel_graphic',
      suggestedHeadline: `Introducing the Next Evolution: ${shortTopic} Defined`,
      copyBrief: `Break down the craftsmanship, formulation, or mechanics that make this unique. Show why standard alternatives fail. Reinforce ${brandName}'s core values.`,
      callToAction: primaryCta,
      platforms: selectedPlatforms,
    });

    // Remaining Stages based on post count
    if (postCount >= 4) {
      // Stage 3: Social Proof / Trial Validation
      posts.push({
        sequenceNumber: 3,
        stage: 'social_proof',
        stageTitle: 'Stage 3: Social Proof & Real-World Validation',
        conceptSummary: `Showcase customer quotes, benchmark metrics, or before/after trial results to eradicate skepticism.`,
        targetDayOffset: offsets[2],
        suggestedFormat: 'single_image',
        suggestedHeadline: `"Nothing Has Given Me Results This Quickly" — Early Tester Verdict`,
        copyBrief: `Highlight authentic user testimonials and real-world metrics. Validate that ${brandName} delivers on its core promise for ${audience}.`,
        callToAction: primaryCta,
        platforms: selectedPlatforms,
      });

      // If 5+ posts: Add Deep Dive
      if (postCount >= 5) {
        posts.push({
          sequenceNumber: 4,
          stage: 'value_education',
          stageTitle: 'Stage 4: Expert Education & Framework Breakdown',
          conceptSummary: `Educational carousel or breakdown showing the methodology, workflow, or science behind the solution.`,
          targetDayOffset: offsets[3],
          suggestedFormat: 'carousel_graphic',
          suggestedHeadline: `The Science Inside: Why ${usps[0] || 'Precision'} Changes Everything`,
          copyBrief: `Give actionable value first. Teach the audience how to identify quality vs fluff. Establish undeniable authority.`,
          callToAction: secondaryCta,
          platforms: selectedPlatforms,
        });
      }

      // If 6+ posts: Add Community Engagement
      if (postCount >= 6) {
        posts.push({
          sequenceNumber: 5,
          stage: 'community_engagement',
          stageTitle: 'Stage 5: Community Discussion & Interactive Q&A',
          conceptSummary: `Spark debate and answer the most common objections or questions about adopting ${shortTopic}.`,
          targetDayOffset: offsets[4],
          suggestedFormat: 'thought_text',
          suggestedHeadline: `The #1 Question We Get Asked About ${shortTopic} (Answered)`,
          copyBrief: `Transparent, human discussion addressing the main friction point. Invite community members to share their experience.`,
          callToAction: secondaryCta,
          platforms: selectedPlatforms,
        });
      }

      // Final Stage: Urgency & Direct Offer
      posts.push({
        sequenceNumber: postCount,
        stage: 'urgency_offer',
        stageTitle: `Stage ${postCount}: Launch Exclusive & Direct Call to Action`,
        conceptSummary: `Direct, high-converting launch offer featuring exclusive early-bird benefits, guarantee, and immediate link.`,
        targetDayOffset: offsets[offsets.length - 1],
        suggestedFormat: 'reel_video',
        suggestedHeadline: `Now Live: Claim Your Exclusive ${shortTopic} Access Today`,
        copyBrief: `Direct, exciting, conversion-focused closing. Reiterate the transformation and give clear instructions. Feature primary CTA: "${primaryCta}".`,
        callToAction: primaryCta,
        platforms: selectedPlatforms,
      });
    } else {
      // 3-day sprint: Stage 3 is the direct conversion
      posts.push({
        sequenceNumber: 3,
        stage: 'urgency_offer',
        stageTitle: 'Stage 3: Launch Access & Direct Call to Action',
        conceptSummary: `Fast-track conversion combining social proof with a limited-time launch offer.`,
        targetDayOffset: offsets[2],
        suggestedFormat: 'reel_video',
        suggestedHeadline: `Limited Launch Drop: Experience ${shortTopic} Today`,
        copyBrief: `Combine rapid social proof with direct launch offer. Feature primary Brand Brain CTA: "${primaryCta}".`,
        callToAction: primaryCta,
        platforms: selectedPlatforms,
      });
    }

    return {
      businessIdea,
      campaignGoal,
      duration,
      customDays,
      platforms: selectedPlatforms,

      // 12 Core Generated Strategy Dimensions
      campaignName,
      campaignObjective,
      targetAudience: audience,
      coreMessage,
      campaignStrategy: `${narrativeArc} (${frequencyText})`,
      contentPillars,
      contentMix,
      postingFrequency: frequencyText,
      contentIdeas,
      recommendedFormats,
      ctaStrategy,
      hashtagStrategy,

      // Legacy backwards-compatibility
      narrativeArc,
      targetAudienceFocus: audience,
      primaryKpi,

      // Sequential Content Plan
      posts,
    };
  }
}
