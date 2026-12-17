import { InMemoryCache } from 'apollo-cache-inmemory';
import { ApolloLink, Observable } from 'apollo-link';
import ApolloClient from 'apollo-client';

export function createApolloClient() {
  const noopLink = new ApolloLink(() => {
    return new Observable(observer => {
      observer.next({ data: {} });
      observer.complete();
    });
  });
  return new ApolloClient({
    link: noopLink,
    cache: new InMemoryCache()
  });
}
