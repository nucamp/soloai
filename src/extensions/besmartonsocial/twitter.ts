import { showUIComponent } from "./helper";
import type { Post, Tweet } from "./types";

export class twitter {
  private element: HTMLElement | null = null;
  private username: string = "";

  constructor() {
    document.addEventListener('focusin', (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      // ignore if the target nearby parent has an id="ui-component-container"
      if (target.closest('#ui-component-container')) {
        return;
      }
      // find the first element named "faceplate-tracker" in the document with the attribute noun="profile"
      const accountButton = document.querySelector('button[aria-label="Account menu"]');
      // Find the <span> child element of accountButton which has text content that includes '@'
      const username = this.extractAuthorFromNode(accountButton!);
      
      if (target.matches('div[role="textbox"][contenteditable="true"]')) {
        showUIComponent(target);
        this.setCurrentElement(target);
        this.setCurrentUsername(username);
      }
    });
  }
  
  public setCurrentUsername(name: string): void {
    this.username = name;
  }
  
  public getCurrentUsername(): string {
    return this.username;
  }

  public getCurrentElement(): HTMLElement | null {
    return this.element;
  }

  public setCurrentElement(element: HTMLElement): void {
    this.element = element;
  }

  // Function to insert text into a Lexical editor
  public insertTextIntoLexical(text: string) {
    // Create a new 'input' event
    const inputEvent = new InputEvent('input', {
      bubbles: true,
      cancelable: true,
      inputType: 'insertText',
      data: text
    });

    // Dispatch the event on the element
    this.element!.dispatchEvent(inputEvent);

    // Force a blur and focus to ensure the editor updates
    this.element!.blur();
    this.element!.focus();
  }

  public generatePost(text: string) {
    this.element!.focus();
  
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', text);
  
    const pasteEvent = new ClipboardEvent('paste', {
      clipboardData,
      bubbles: true,
    });
  
    this.element!.dispatchEvent(pasteEvent);
  }
  
  
  public getPosts (): Post[] {
    const topConversationElement = document.querySelector(
      'div[aria-label="Timeline: Conversation"]'
    ) as HTMLElement;

    const allConversationElements = topConversationElement?.querySelectorAll('div[data-testid="cellInnerDiv"]');
    // For each conversation element, append it to the conversation div if it includes a div element with the attribute data-testid="inline_reply_offscreen"
    const posts = this.parseConversation(allConversationElements);
    return posts as Post[];
  }

  private parseConversation(conversationElements: NodeListOf<Element>): Tweet[] {
    const tweets: Tweet[] = [];
  
    // Now find all tweet articles
    let passedReply = false;
    conversationElements.forEach((conversationElement) => {
      if (!passedReply) {
        const articles = conversationElement.querySelectorAll('article[role="article"][data-testid="tweet"]');

        articles.forEach((article) => {
            // Check for nested quoted tweets within the article and extract them first
            const quotedTweetDivs = article.querySelectorAll('div[role="link"]');
    
            quotedTweetDivs.forEach((quotedDiv) => {
                const quotedAuthor = this.extractAuthorFromNode(quotedDiv);
                const quotedContent = this.extractContentFromNode(quotedDiv);
    
                if (quotedAuthor && quotedContent) {
                    tweets.push({ author: quotedAuthor, content: quotedContent });
                }
            });
    
            // Extract main tweet's author and content
            const author = this.extractAuthorFromNode(article);
            const content = this.extractContentFromNode(article);
    
            if (author && content) {
                tweets.push({ author, content });
            }
        });        
      }
      if (conversationElement.querySelector('div[data-testid="inline_reply_offscreen"]')) {
        passedReply = true;
      }
    })
    return tweets;
  }
  
  private extractAuthorFromNode(node: Element): string {
    const usernameElements = node?.querySelectorAll('span');
    const authors: string[] = [];
    usernameElements?.forEach((span) => {
      if (span.textContent?.includes('@')) {
        authors.push(span.textContent.split('@')[1] ?? '');
      }
    });

    return authors[0];
  }

  private extractContentFromNode(node: Element): string {
      const contentDiv = node.querySelector('[data-testid="tweetText"]');
      const text = contentDiv ? contentDiv?.textContent?.trim() : ''
      return text ?? '';
  }
}