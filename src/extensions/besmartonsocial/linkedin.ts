import { showUIComponent } from "./helper";
import type { Post } from "./types";

export class linkedin {
  private element: HTMLElement | null = null;
  private username: string = "";

  constructor() {
    document.addEventListener('focusin', (event: FocusEvent) => {
      const target = event.target as HTMLElement;
      // ignore if the target nearby parent has an id="ui-component-container"
      if (target.closest('#ui-component-container')) {
        return;
      }
      
      const accountNameH3 = document.querySelector('h3.profile-card-name');
      
      const username = accountNameH3?.textContent?.trim() ?? '';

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
    console.log("this.element",this.element);
  
    // Set the innerHTML or textContent
    this.element!.innerHTML = text;

    // Dispatch an input event
    const event = new InputEvent('input', {
      bubbles: true,
      cancelable: true,
    });
    this.element!.dispatchEvent(event);
    // this.insertTextIntoLexical(text);
  }
  
  
  public getPosts (): Post[] {
    const posts: Post[] = []
  
    const topPost = this.element?.closest('div[data-view-name="feed-full-update"]') as HTMLElement;
    const topComments = this.element?.closest('article.comments-comment-entity') as HTMLElement;
    const mainPost:Post = {
      author: topPost?.querySelector('span.update-components-actor__name')?.textContent?.trim() ?? '',
      content: topPost?.querySelector('div.update-components-text')?.textContent?.trim() ?? ''
    }
    posts.push(mainPost);
    if (topComments) {
      const topComment = this.extractPostFromNode(topComments);
      posts.push(topComment);
      const topCommentReplies = topComments.querySelector('div.comments-replies-list')

      topCommentReplies?.querySelectorAll('div.comments-thread-entity').forEach((comment) => {
        const isPreview = comment.querySelector('h3')?.closest('article.comments-url-article-preview__description');
        const post = this.extractPostFromNode(comment);
        if (post.author && post.content && !isPreview) {
          posts.push(post);
        }
      })
    }

    const respondTo = this.element?.textContent?.trim();


    if (respondTo) {
      const respondToIndex = posts.findIndex((post) => post.author === respondTo);
      // return posts up to the respondToIndex included
      const slicedPosts = posts.slice(0, respondToIndex + 1);
      console.log("slicedPosts", slicedPosts);
      if (respondToIndex !== -1) return slicedPosts;
    }
    console.log("posts", posts);
    return posts as Post[];
  }

  private extractPostFromNode(node: Element): Post {
    return {
      author: node?.querySelector('h3')?.textContent?.trim() ?? '',
      content: node?.querySelector('div.update-components-text')?.textContent?.trim() ?? ''
    }
  }
}