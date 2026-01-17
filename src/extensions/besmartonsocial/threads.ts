import { showUIComponent } from "./helper";
import type { Post } from "./types";

export class threads {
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
      const faceplateTracker = document.querySelector('faceplate-tracker[noun="profile"]');
      // Find the nearest a tag child of faceplateTracker
      const faceplate = faceplateTracker?.querySelector('a');
      // Get the href of the a tag
      const href = faceplate?.getAttribute('href');
      // The username is /user/${username}/ where ${username} is the value of the href attribute. Extract the username from the href
      const username = href?.split('/').filter((h) => h).pop() ?? '';
  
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

  // Function to be called when the event is triggered
  public generatePost(text: string) {
    this.element!.focus();
    
    // Clear existing content
    this.element!.innerHTML = '<p><br></p>';
    
    // Insert the new text
    this.insertTextIntoLexical(text);
  }

  public getPosts (): Post[] {
    const posts: Post[] = []
  
    const mainPost:Post = {
      title: '',
      author: '',
      content: ''
    }
  
    // Find the top post on the page
    const topPost: HTMLHeadingElement | null = document.querySelector('article[role="article"][tabindex="0"]');
    if (topPost) {
      mainPost.title = topPost.getAttribute('post-title') || '';
      mainPost.author = topPost.getAttribute('author') || '';
    }
    // Fine the nearest child of topPost with a div element with an attribute named 'slot' with a value 'text-body'
    const contentElement = topPost?.querySelector('div[slot="text-body"]');
    if (contentElement) {
      mainPost.content = contentElement.textContent || '';
    }
  
    let count = 0;
    const maxIterations = 10;
    let shredditCommentElement = this.element!.closest('shreddit-comment');
    while (shredditCommentElement && count < maxIterations) {
      const content: Post = {author: '', content: '', title: ''};
    
      content.author = shredditCommentElement.getAttribute('author') || '';
    
      // Find the nearest child div element with an attribute named 'slot' with a value 'comment'
      const commentElement = shredditCommentElement.querySelector('div[slot="comment"]');
      if (commentElement) {
        content.content = commentElement.textContent || '';
      }
    
      posts.push(content);
    
      // Move up to the parent shreddit-comment, ensuring the chaining does not return undefined
      const parentShredditComment = shredditCommentElement.parentElement?.closest('shreddit-comment') || null;
      shredditCommentElement = parentShredditComment;
  
      // Increment the counter
      count++;
    }
  
    // Add the main post to the content tree
    posts.push(mainPost);
    return posts.reverse();
  }
}