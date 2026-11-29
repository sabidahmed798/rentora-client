const BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:5000";


export  const createproduct = async (data: FormData) => {
   const res = await fetch(`${BASE_URL}/product`,{
    method: "POST",
    headers: {
        'content-type': 'application/json',
    },
    body: JSON.stringify(data),

   } );
   return res.json(); 
}

export const deleteproduct = async (productId: string) => {
  const res = await fetch(`${BASE_URL}/product/${productId}`, {
    method: "DELETE",
  });
  if (!res.ok) {
    throw new Error(`Delete failed with status ${res.status}`);
  }
  return res.json();
};