export const en = {
  meta: {
    title: 'DOWNLY — Download videos. Simply and quickly.',
    description: 'Your simple destination for authorized video downloads.',
  },
  skipToContent: 'Skip to content',
  nav: {
    home: 'Home',
    howItWorks: 'How It Works',
    faq: 'FAQ',
    primaryLabel: 'Primary navigation',
    menuLabel: 'Mobile navigation',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
  },
  language: {
    label: 'Language',
    change: 'Change language',
  },
  hero: {
    badge: 'Authorized downloads only',
    titleStart: 'Download Videos',
    titleAccent: 'Easily',
    subtitle: 'Your simple destination for authorized video downloads.',
    inputLabel: 'Video link',
    placeholder: 'Paste a video link here…',
    paste: 'Paste',
    clear: 'Clear link',
    analyze: 'Analyze Link',
    trust: {
      noAccount: 'No account required',
      mobile: 'Works on mobile',
      platforms: '4 supported platforms',
    },
  },
  analyzer: {
    empty: {
      title: 'No link analyzed yet',
      description:
        'Check a video link above. Only approved creator originals can be downloaded; other links offer official alternatives.',
    },
    checking: {
      title: 'Checking your link…',
      description:
        'The server is checking the download grant and authorized original. This may take a few moments.',
    },
    error: {
      title: 'Unable to analyze this link',
    },
    notice: {
      title: 'Clipboard access was blocked',
      descriptionDesktop: 'Paste the link manually with {shortcut}.',
      descriptionTouch: 'Press and hold the field, then choose “Paste”.',
    },
    issues: {
      empty: 'Enter a video link to analyze.',
      malformed: 'That doesn’t look like a valid link. Use a full address starting with https://',
      unsupported:
        'This platform isn’t supported yet. Use a link from TikTok, Instagram, Facebook or YouTube.',
      not_video:
        'This looks like a {platform} page, not a direct video link. Open the video and copy its link.',
      generic: 'Something went wrong while checking the link. Please try again.',
    },
    detected: '{platform} link detected',
    authorization:
      'I own this video or have explicit permission to download it, and my use complies with the platform’s terms. Public availability alone does not grant permission.',
    ready: {
      cancel: 'Cancel download',
      progress: '{percent}% transferred — saving is confirmed only after verification.',
      bytes: 'B',
      kibibytes: 'KiB',
      browserManaged:
        'Handed to your browser. Check Downloads for progress and completion; this page cannot verify a browser-managed save. An error may open in a separate tab.',
      title: 'Available formats',
      description:
        'Only approved original video files with audio are listed, not extracted platform streams. Your checkbox alone does not grant permission.',
      megabytes: 'MiB',
      download: 'Download',
      downloading: 'Downloading…',
      saved: 'Save again',
      expiry:
        'Results expire shortly. If a source expires, analyze the link again. Files are transferred through DOWNLY with size and time limits.',
    },
    officialAlternative: 'Open official tools',
    officialAlternatives: {
      youtube:
        'Use YouTube Studio to download your own uploads, or ask the creator for an authorized original file. Public YouTube links are not download permission.',
      tiktok:
        'Use TikTok’s own Save video option where the creator enables it, or request an authorized original from the creator.',
      instagram:
        'Use Meta Accounts Center to export your own information, or ask the creator for an authorized original. Account access alone does not grant redistribution rights.',
      facebook:
        'Use Meta Accounts Center or the platform’s creator tools for your own content, or request an authorized original from its owner.',
    },
    apiErrors: {
      authorization_expired:
        'The download authorization has expired. Ask the operator or creator to renew it, or use official tools.',
      download_cancelled:
        'Download cancelled. No completed save has been confirmed. You can try again.',
      server_error: 'The server could not complete the request. Please try again later.',
      unsupported_url:
        'This platform URL format is not supported. Use a direct video link or the official tools.',
      integration_unavailable:
        'No usable authorized-original integration is configured. DOWNLY will not extract media from platform pages.',
      operation_not_supported:
        'This link needs an unsupported platform operation. Use a direct content link with an approved original-file grant, or the official tools.',
      permission_required:
        'No current download grant exists for this content. A public link or permission checkbox is not sufficient.',
      content_unavailable:
        'The authorized original file is not currently accessible. Contact its creator or use the official tools.',
      download_in_progress:
        'This format is already transferring. Check browser Downloads before retrying.',
      save_failed:
        'Could not open or write the selected file. Check save permissions and available storage.',
      invalid_url: 'Enter a valid HTTP or HTTPS video URL without credentials or custom ports.',
      unsupported_platform: 'Use a video link from TikTok, Instagram, Facebook, or YouTube.',
      unsafe_url: 'This URL or its destination is not a permitted public internet address.',
      restricted_content:
        'This source is private, restricted, age-gated, or requires authentication. We cannot bypass those restrictions.',
      unauthorized_download:
        'Confirm that you own this video or have explicit permission to download it.',
      no_formats:
        'No eligible standalone video with audio is available within the size limit. Protected, segmented, separate-track, and unknown-size formats are excluded.',
      file_too_large: 'The video exceeds the server’s configured file-size or duration limit.',
      processing_failed:
        'This source could not be analyzed. It may be unavailable or unsupported by the extractor.',
      processing_timeout: 'Processing took too long. Please try again later.',
      temporary_error: 'The source or server is temporarily unavailable. Please try again later.',
      rate_limited: 'Too many requests. Wait a minute before trying again.',
      server_busy: 'The server is at capacity. Please try again shortly.',
      job_not_found: 'These results have expired or are unavailable. Analyze the link again.',
      job_not_ready: 'The analysis is still processing. Please try again shortly.',
      format_not_found: 'This format is unavailable. Analyze the link again.',
      source_expired: 'The source link expired or could not be downloaded. Analyze the link again.',
      invalid_request: 'The request was invalid. Check the link and try again.',
      network_error:
        'Could not reach the service or the transfer was interrupted. Check your connection and try again.',
    },
  },
  platforms: {
    eyebrow: 'Supported platforms',
    title: 'Four platforms, one place',
    description: 'Paste a link from any of these platforms to get started.',
    supported: 'Supported',
    tiktok: {
      name: 'TikTok',
      description: 'Short videos and clips',
    },
    instagram: {
      name: 'Instagram',
      description: 'Reels, posts and IGTV',
    },
    facebook: {
      name: 'Facebook',
      description: 'Videos, Reels and Watch',
    },
    youtube: {
      name: 'YouTube',
      description: 'Videos and Shorts',
    },
  },
  howItWorks: {
    eyebrow: 'How It Works',
    title: 'Three steps, zero friction',
    description: 'A simple path from link to file, for content you are permitted to download.',
    steps: {
      copy: {
        title: 'Copy your video link',
        description:
          'Open the video on its platform and copy the link from the address bar or the share menu.',
      },
      analyze: {
        title: 'Paste and analyze it',
        description:
          'Confirm your permission, then select “Analyze Link”. The server checks the source and lists eligible formats, if any.',
      },
      download: {
        title: 'Download an available authorized format',
        description:
          'Choose an available format. DOWNLY transfers the file within its size and time limits; no authentication or DRM is bypassed.',
      },
    },
  },
  features: {
    eyebrow: 'Features',
    title: 'Built for speed and simplicity',
    description: 'Everything you need, and nothing you don’t.',
    items: {
      simple: {
        title: 'Simple interface',
        description: 'One field and one button. No clutter and no learning curve.',
      },
      mobile: {
        title: 'Mobile friendly',
        description: 'A responsive layout that works in any modern mobile browser.',
      },
      fast: {
        title: 'Fast processing',
        description: 'A lightweight interface engineered for quick responses and minimal waiting.',
      },
      noAccount: {
        title: 'No account required',
        description: 'No sign-up, no email and no password. Just paste and go.',
      },
    },
  },
  faq: {
    eyebrow: 'FAQ',
    title: 'Answers to your questions',
    description: 'Everything you need to know about DOWNLY.',
    items: {
      platforms: {
        question: 'Which platforms does DOWNLY support?',
        answer:
          'DOWNLY recognizes TikTok, Instagram, Facebook and YouTube links. Downloads require an operator-approved public original-file grant. Platform streams are not extracted; other links show official alternatives.',
      },
      account: {
        question: 'Do I need an account?',
        answer: 'No. There is no sign-up and no login. Paste a link and continue.',
      },
      legal: {
        question: 'Is it legal to download videos?',
        answer:
          'It depends on the video. Only download content you own or have permission to download, and respect the platform’s terms and copyright law. DOWNLY is built for authorized content only.',
      },
      analyze: {
        question: 'What happens when I select “Analyze Link”?',
        answer:
          'After your confirmation, the backend checks the URL, an operator-approved original-file grant and actual original-file access. Without a current grant/integration, it shows an explanation and official tools, never invented formats.',
      },
      formats: {
        question: 'Which formats will be available?',
        answer:
          'Only approved non-DRM original MP4, WebM or MOV files with audio and a measured size within the server limit are listed. No merging, platform-stream extraction or protected formats.',
      },
      mobile: {
        question: 'Does DOWNLY work on mobile?',
        answer:
          'Yes. The interface is fully responsive and works in modern browsers on phones, tablets and desktops.',
      },
      availability: {
        question: 'Why might analysis or a download fail?',
        answer:
          'A link may have no configured integration or approved grant; its grant or original URL may expire, be revoked, or become inaccessible. DOWNLY offers official alternatives, does not bypass restrictions, and never invents formats.',
      },
    },
  },
  footer: {
    tagline: 'Download videos. Simply and quickly.',
    description: 'A clean, focused tool for authorized video downloads.',
    explore: 'Explore',
    company: 'Company & legal',
    about: 'About',
    contact: 'Contact',
    privacy: 'Privacy Policy',
    terms: 'Terms of Service',
    copyright: 'Copyright',
    rights: 'All rights reserved.',
    trademarks:
      'TikTok, Instagram, Facebook and YouTube are trademarks of their respective owners.',
    phase: 'Phase 2 · Connected backend',
  },
  legal: {
    notice:
      'Policy template — obtain legal review and configure real contact details before public launch.',
    close: 'Close',
    about: {
      title: 'About DOWNLY',
      sections: [
        {
          heading: 'What DOWNLY is',
          body: [
            'DOWNLY is a simple, focused tool for downloading videos you are authorized to save.',
          ],
        },
        {
          heading: 'Current status',
          body: [
            'Phase 2 connects this interface to a real FastAPI backend. Submitted links are sent to the server for public metadata analysis; eligible files are streamed through it without permanent media storage.',
          ],
        },
        {
          heading: 'Availability and permissions',
          body: [
            'You must own the content or have permission to download it. A public URL is not proof of permission. DOWNLY does not verify ownership independently and cannot guarantee an available format.',
          ],
        },
      ],
    },
    contact: {
      title: 'Contact',
      sections: [
        {
          heading: 'Get in touch',
          body: ['Questions, feedback or copyright concerns? We would like to hear from you.'],
        },
      ],
    },
    contactEmailLabel: 'Email',
    contactPlaceholderNote:
      'This is a placeholder address. Update it in src/config/site.ts before launch.',
    privacy: {
      title: 'Privacy Policy',
      updated: 'Last updated: 2 December 2026',
      sections: [
        {
          heading: 'Information we collect',
          body: [
            'No accounts, analytics, or advertising cookies are included. The backend processes submitted URLs and network addresses for analysis and abuse prevention. Your hosting provider may retain operational logs under its own policy.',
          ],
        },
        {
          heading: 'Links you paste',
          body: [
            'Submitted URLs, short-lived source URLs, and results are held in server memory until the configured job expiry (10 minutes by default) or restart. Media passes through the server to your browser and is not saved to disk. Do not submit private links, credentials, or session tokens.',
          ],
        },
        {
          heading: 'Local storage',
          body: [
            'Your language preference is saved in your browser’s local storage (downly.locale). You can clear it at any time from your browser settings.',
          ],
        },
        {
          heading: 'Third-party services',
          body: [
            'The backend contacts the selected platform and its public media/CDN providers to analyze and transfer eligible content. Those providers see the server’s requests. Deployment providers handle network traffic and may retain logs. We never request your platform passwords or session cookies.',
          ],
        },
        {
          heading: 'Changes',
          body: [
            'We will update this policy whenever the way data is handled changes, and we will revise the date above.',
          ],
        },
      ],
    },
    terms: {
      title: 'Terms of Service',
      sections: [
        {
          heading: 'Acceptance',
          body: ['By using DOWNLY you agree to these terms.'],
        },
        {
          heading: 'Permitted use',
          body: [
            'You may use DOWNLY to download videos you own, videos you have explicit permission to download, and videos whose rights holders make them available for download.',
          ],
        },
        {
          heading: 'Prohibited use',
          body: [
            'You may not use DOWNLY to download copyrighted content without permission, to circumvent technical restrictions, or to redistribute content without authorization.',
          ],
        },
        {
          heading: 'Availability',
          body: [
            'Formats and access depend on the upstream provider. Requests are subject to processing, file-size, expiry, and rate limits. Restricted or DRM-protected sources are not supported. Availability is not guaranteed.',
          ],
        },
        {
          heading: 'Disclaimer',
          body: [
            'The site is provided “as is” without warranties of any kind. DOWNLY is not liable for any damage arising from the use of the site or from content downloaded by users.',
          ],
        },
        {
          heading: 'Changes',
          body: [
            'We may update these terms from time to time. Updates take effect when they are published on this page.',
          ],
        },
      ],
    },
    copyright: {
      title: 'Copyright & trademarks',
      sections: [
        {
          heading: 'Respecting creators',
          body: [
            'DOWNLY respects the rights of creators. Only download videos you own or have permission to download.',
          ],
        },
        {
          heading: 'No content hosting',
          body: [
            'DOWNLY does not permanently host media files. Eligible files are transferred through bounded server streams only after a permission confirmation. Public access alone is not a grant of download rights.',
          ],
        },
        {
          heading: 'Reporting concerns',
          body: [
            'If you believe your work is being used without authorization through this service, please contact us and we will look into it.',
          ],
        },
        {
          heading: 'Trademarks',
          body: [
            'TikTok, Instagram, Facebook and YouTube are trademarks of their respective owners. DOWNLY is not affiliated with or endorsed by any of them.',
          ],
        },
      ],
    },
  },
};

export type Dictionary = typeof en;
